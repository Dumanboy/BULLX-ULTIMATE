// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Minimal ERC-20 surface. Only vetted, standard-transfer assets should be allowlisted.
interface IBullxERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 value) external returns (bool);
    function approve(address spender, uint256 value) external returns (bool);
}

interface IBullxSwapAdapter {
    function swap(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        bytes calldata adapterData
    ) external returns (uint256 amountOut);
}

interface IAaveV3PoolFlash {
    function flashLoanSimple(
        address receiverAddress,
        address asset,
        uint256 amount,
        bytes calldata params,
        uint16 referralCode
    ) external;
}

interface IERC3156FlashBorrower {
    function onFlashLoan(
        address initiator,
        address token,
        uint256 amount,
        uint256 fee,
        bytes calldata data
    ) external returns (bytes32);
}

interface IERC3156FlashLender {
    function flashLoan(
        IERC3156FlashBorrower receiver,
        address token,
        uint256 amount,
        bytes calldata data
    ) external returns (bool);
}

interface IMorphoBlueFlash {
    function flashLoan(address token, uint256 assets, bytes calldata data) external;
}

interface IBalancerFlashRecipient {
    function receiveFlashLoan(
        IBullxERC20[] memory tokens,
        uint256[] memory amounts,
        uint256[] memory feeAmounts,
        bytes memory userData
    ) external;
}

interface IBalancerVaultFlash {
    function flashLoan(
        IBalancerFlashRecipient recipient,
        IBullxERC20[] memory tokens,
        uint256[] memory amounts,
        bytes memory userData
    ) external;
}

/// Uniswap V3 pools expose a same-transaction flash primitive with token-side fees.
interface IUniswapV3FlashPool {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function flash(address recipient, uint256 amount0, uint256 amount1, bytes calldata data) external;
}

/// @title BULLX Multi-Provider Flash Executor
/// @notice Atomic single-asset flash execution. No arbitrary target calls or user-supplied router addresses.
/// @dev Profit is measured after lender repayment and before external gas/L1/MEV costs.
contract BullxMultiProviderFlashExecutor is
    IERC3156FlashBorrower,
    IBalancerFlashRecipient
{
    enum ProviderKind {
        NONE,
        AAVE_V3,
        ERC3156,
        MORPHO_BLUE,
        BALANCER_V2,
        UNISWAP_V3_POOL
    }

    struct ExecutionPlan {
        address provider;
        address asset;
        uint256 amount;
        uint256 minProfit;
        uint256 deadline;
        address[] adapters;
        address[] path;
        uint256[] minAmountOut;
        bytes[] adapterData;
    }

    bytes32 public constant ERC3156_CALLBACK_SUCCESS =
        keccak256("ERC3156FlashBorrower.onFlashLoan");

    uint256 public constant BPS = 10_000;
    uint256 public constant MAX_ROUTE_STEPS = 5;

    address public owner;
    address public pendingOwner;
    address public immutable profitRecipient;

    mapping(address => uint256) public maxLoanPerAsset;
    mapping(address => uint256) public dailyLoanLimitPerAsset;
    mapping(address => uint256) public dailyVolumeUsedPerAsset;
    mapping(address => uint32) private assetQuotaDay;
    uint16 public immutable maxFlashFeeBps;
    uint32 public immutable maxTradesPerDay;
    uint32 public immutable cooldownSeconds;
    uint32 public immutable maxDeadlineSeconds;

    bool public paused;
    bool private executing;

    uint256 public dailyVolumeUsed;
    uint32 public dailyTradesUsed;
    uint32 private quotaDay;
    uint256 public lastExecutionAt;

    mapping(address => bool) public operators;
    mapping(address => ProviderKind) public providerKinds;
    mapping(address => bool) public allowedAssets;
    mapping(address => bool) public allowedAdapters;

    bytes32 private pendingPlanHash;
    address private pendingProvider;
    address private pendingAsset;
    uint256 private pendingAmount;
    uint256 private baselineBalance;
    uint256 private executionFee;

    error Unauthorized();
    error ContractPaused();
    error ExecutionInProgress();
    error InvalidConfiguration();
    error InvalidPlan();
    error ProviderNotAllowed();
    error AssetNotAllowed();
    error AdapterNotAllowed();
    error CallbackNotAuthorized();
    error CallbackMissing();
    error FeeAboveLimit();
    error InsufficientLiquidity();
    error InsufficientProfit();
    error DailyLimitExceeded();
    error DailyTradeLimitExceeded();
    error CooldownActive();
    error DeadlineExpired();
    error TokenCallFailed();
    error AdapterOutputMismatch();

    event OwnershipTransferStarted(address indexed currentOwner, address indexed pendingOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event OperatorUpdated(address indexed operator, bool allowed);
    event ProviderUpdated(address indexed provider, ProviderKind kind);
    event AssetUpdated(address indexed asset, bool allowed);
    event AssetLimitsUpdated(address indexed asset, uint256 maxLoanPerTx, uint256 dailyLoanLimit);
    event AdapterUpdated(address indexed adapter, bool allowed);
    event PauseUpdated(bool paused);
    event FlashTradeExecuted(
        address indexed provider,
        address indexed asset,
        uint256 amount,
        uint256 fee,
        uint256 profit,
        address indexed recipient
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    modifier onlyOperator() {
        if (msg.sender != owner && !operators[msg.sender]) revert Unauthorized();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert ContractPaused();
        _;
    }

    modifier whenIdle() {
        if (executing) revert ExecutionInProgress();
        _;
    }

    constructor(
        address profitRecipient_,
        uint16 maxFlashFeeBps_,
        uint32 maxTradesPerDay_,
        uint32 cooldownSeconds_,
        uint32 maxDeadlineSeconds_
    ) {
        if (
            profitRecipient_ == address(0) ||
            maxFlashFeeBps_ == 0 ||
            maxFlashFeeBps_ > 1_000 ||
            maxTradesPerDay_ == 0 ||
            maxDeadlineSeconds_ == 0 ||
            maxDeadlineSeconds_ > 900
        ) revert InvalidConfiguration();

        owner = msg.sender;
        profitRecipient = profitRecipient_;
        maxFlashFeeBps = maxFlashFeeBps_;
        maxTradesPerDay = maxTradesPerDay_;
        cooldownSeconds = cooldownSeconds_;
        maxDeadlineSeconds = maxDeadlineSeconds_;
        paused = true;
        emit OwnershipTransferred(address(0), msg.sender);
        emit PauseUpdated(true);
    }

    function transferOwnership(address newOwner) external onlyOwner whenIdle {
        if (newOwner == address(0) || newOwner == owner) revert InvalidConfiguration();
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    function acceptOwnership() external whenIdle {
        if (msg.sender != pendingOwner) revert Unauthorized();
        address previous = owner;
        owner = msg.sender;
        pendingOwner = address(0);
        emit OwnershipTransferred(previous, msg.sender);
    }

    function setPaused(bool value) external onlyOwner whenIdle {
        paused = value;
        emit PauseUpdated(value);
    }

    function setOperator(address account, bool allowed) external onlyOwner whenIdle {
        if (account == address(0)) revert InvalidConfiguration();
        operators[account] = allowed;
        emit OperatorUpdated(account, allowed);
    }

    function setProvider(address provider, ProviderKind kind) external onlyOwner whenIdle {
        if (provider == address(0)) revert InvalidConfiguration();
        if (kind != ProviderKind.NONE && provider.code.length == 0) revert InvalidConfiguration();
        providerKinds[provider] = kind;
        emit ProviderUpdated(provider, kind);
    }

    function setAsset(address asset, bool allowed) external onlyOwner whenIdle {
        if (asset == address(0) || (allowed && asset.code.length == 0)) revert InvalidConfiguration();
        allowedAssets[asset] = allowed;
        if (!allowed) {
            maxLoanPerAsset[asset] = 0;
            dailyLoanLimitPerAsset[asset] = 0;
            dailyVolumeUsedPerAsset[asset] = 0;
        }
        emit AssetUpdated(asset, allowed);
    }

    /// @notice Configure caps in this token's base units. No asset can execute until its limits are set.
    function setAssetLimits(address asset, uint256 maxLoanPerTx_, uint256 dailyLoanLimit_) external onlyOwner whenIdle {
        if (
            asset == address(0) ||
            !allowedAssets[asset] ||
            asset.code.length == 0 ||
            maxLoanPerTx_ == 0 ||
            dailyLoanLimit_ < maxLoanPerTx_
        ) revert InvalidConfiguration();
        maxLoanPerAsset[asset] = maxLoanPerTx_;
        dailyLoanLimitPerAsset[asset] = dailyLoanLimit_;
        emit AssetLimitsUpdated(asset, maxLoanPerTx_, dailyLoanLimit_);
    }

    function setAdapter(address adapter, bool allowed) external onlyOwner whenIdle {
        if (adapter == address(0) || (allowed && adapter.code.length == 0)) revert InvalidConfiguration();
        allowedAdapters[adapter] = allowed;
        emit AdapterUpdated(adapter, allowed);
    }

    /// @notice Start one atomic loan-and-route execution.
    /// @dev The route must start and finish in the borrowed asset. Off-chain policy must include gas/L1/MEV costs.
    function execute(ExecutionPlan calldata plan)
        external
        onlyOperator
        whenNotPaused
        whenIdle
        returns (uint256 profit)
    {
        _validatePlan(plan);
        _consumeQuota(plan.asset, plan.amount);

        uint256 initialBalance = IBullxERC20(plan.asset).balanceOf(address(this));
        bytes memory payload = abi.encode(plan);
        ProviderKind kind = providerKinds[plan.provider];

        executing = true;
        executionFee = 0;
        pendingPlanHash = keccak256(payload);
        pendingProvider = plan.provider;
        pendingAsset = plan.asset;
        pendingAmount = plan.amount;
        baselineBalance = initialBalance;

        if (kind == ProviderKind.AAVE_V3) {
            IAaveV3PoolFlash(plan.provider).flashLoanSimple(
                address(this), plan.asset, plan.amount, payload, 0
            );
        } else if (kind == ProviderKind.ERC3156) {
            bool ok = IERC3156FlashLender(plan.provider).flashLoan(
                IERC3156FlashBorrower(address(this)), plan.asset, plan.amount, payload
            );
            if (!ok) revert CallbackNotAuthorized();
        } else if (kind == ProviderKind.MORPHO_BLUE) {
            IMorphoBlueFlash(plan.provider).flashLoan(plan.asset, plan.amount, payload);
        } else if (kind == ProviderKind.BALANCER_V2) {
            IBullxERC20[] memory tokens = new IBullxERC20[](1);
            uint256[] memory amounts = new uint256[](1);
            tokens[0] = IBullxERC20(plan.asset);
            amounts[0] = plan.amount;
            IBalancerVaultFlash(plan.provider).flashLoan(
                IBalancerFlashRecipient(address(this)), tokens, amounts, payload
            );
        } else if (kind == ProviderKind.UNISWAP_V3_POOL) {
            address token0 = IUniswapV3FlashPool(plan.provider).token0();
            address token1 = IUniswapV3FlashPool(plan.provider).token1();
            if (token0 == address(0) || token1 == address(0) || token0 == token1) {
                revert InvalidPlan();
            }
            if (plan.asset == token0) {
                IUniswapV3FlashPool(plan.provider).flash(address(this), plan.amount, 0, payload);
            } else if (plan.asset == token1) {
                IUniswapV3FlashPool(plan.provider).flash(address(this), 0, plan.amount, payload);
            } else {
                revert InvalidPlan();
            }
        } else {
            revert ProviderNotAllowed();
        }

        if (pendingPlanHash != bytes32(0)) revert CallbackMissing();

        uint256 finalBalance = IBullxERC20(plan.asset).balanceOf(address(this));
        if (finalBalance < initialBalance) revert InsufficientProfit();
        profit = finalBalance - initialBalance;
        if (profit < plan.minProfit) revert InsufficientProfit();

        _safeTransfer(plan.asset, profitRecipient, profit);
        if (IBullxERC20(plan.asset).balanceOf(address(this)) < initialBalance) {
            revert InsufficientProfit();
        }

        pendingProvider = address(0);
        pendingAsset = address(0);
        pendingAmount = 0;
        baselineBalance = 0;
        executing = false;

        uint256 feePaid = executionFee;
        executionFee = 0;
        emit FlashTradeExecuted(
            plan.provider, plan.asset, plan.amount,
            feePaid, profit, profitRecipient
        );
    }

    /// @inheritdoc IERC3156FlashBorrower
    function onFlashLoan(
        address initiator,
        address token,
        uint256 amount,
        uint256 fee,
        bytes calldata data
    ) external override returns (bytes32) {
        if (providerKinds[msg.sender] != ProviderKind.ERC3156) revert CallbackNotAuthorized();
        if (initiator != address(this)) revert CallbackNotAuthorized();
        _processCallback(data, token, amount, fee, false);
        return ERC3156_CALLBACK_SUCCESS;
    }

    /// @notice Aave V3 simple flash-loan callback.
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external returns (bool) {
        if (providerKinds[msg.sender] != ProviderKind.AAVE_V3) revert CallbackNotAuthorized();
        if (initiator != address(this)) revert CallbackNotAuthorized();
        _processCallback(params, asset, amount, premium, false);
        return true;
    }

    /// @notice Uniswap V3 pool flash callback. Exactly one token side may be borrowed.
    function uniswapV3FlashCallback(uint256 fee0, uint256 fee1, bytes calldata data) external {
        if (providerKinds[msg.sender] != ProviderKind.UNISWAP_V3_POOL) revert CallbackNotAuthorized();
        address token0 = IUniswapV3FlashPool(msg.sender).token0();
        address token1 = IUniswapV3FlashPool(msg.sender).token1();
        uint256 fee;
        if (pendingAsset == token0 && token0 != address(0) && fee1 == 0) {
            fee = fee0;
        } else if (pendingAsset == token1 && token1 != address(0) && fee0 == 0) {
            fee = fee1;
        } else {
            revert CallbackNotAuthorized();
        }
        _processCallback(data, pendingAsset, pendingAmount, fee, false);
    }

    /// @notice Morpho Blue flash-loan callback. Morpho's current core interface charges zero fee.
    function onMorphoFlashLoan(uint256 assets, bytes calldata data) external {
        if (providerKinds[msg.sender] != ProviderKind.MORPHO_BLUE) revert CallbackNotAuthorized();
        _processCallback(data, pendingAsset, assets, 0, false);
    }

    /// @inheritdoc IBalancerFlashRecipient
    function receiveFlashLoan(
        IBullxERC20[] memory tokens,
        uint256[] memory amounts,
        uint256[] memory feeAmounts,
        bytes memory userData
    ) external override {
        if (providerKinds[msg.sender] != ProviderKind.BALANCER_V2) revert CallbackNotAuthorized();
        if (tokens.length != 1 || amounts.length != 1 || feeAmounts.length != 1) {
            revert CallbackNotAuthorized();
        }
        _processCallback(
            userData,
            address(tokens[0]),
            amounts[0],
            feeAmounts[0],
            true
        );
    }

    function _processCallback(
        bytes memory data,
        address asset,
        uint256 amount,
        uint256 fee,
        bool pushRepayment
    ) private {
        if (
            !executing ||
            msg.sender != pendingProvider ||
            pendingProvider == address(0) ||
            keccak256(data) != pendingPlanHash
        ) revert CallbackNotAuthorized();

        ProviderKind kind = providerKinds[msg.sender];
        if (
            (kind == ProviderKind.AAVE_V3 && pushRepayment) ||
            (kind == ProviderKind.ERC3156 && pushRepayment) ||
            (kind == ProviderKind.MORPHO_BLUE && pushRepayment) ||
            (kind == ProviderKind.BALANCER_V2 && !pushRepayment) ||
            (kind == ProviderKind.UNISWAP_V3_POOL && pushRepayment) ||
            kind == ProviderKind.NONE
        ) revert CallbackNotAuthorized();

        ExecutionPlan memory plan = abi.decode(data, (ExecutionPlan));
        if (
            plan.provider != msg.sender ||
            plan.asset != asset ||
            plan.amount != amount ||
            pendingAsset != asset ||
            pendingAmount != amount
        ) revert CallbackNotAuthorized();

        if (block.timestamp > plan.deadline) revert DeadlineExpired();
        if (fee > (amount * maxFlashFeeBps) / BPS) revert FeeAboveLimit();
        executionFee = fee;

        // Clear the one-shot callback authorization before calling any swap adapter.
        pendingPlanHash = bytes32(0);
        pendingProvider = address(0);

        _runRoute(plan);

        uint256 requiredBalance = baselineBalance + amount + fee + plan.minProfit;
        if (IBullxERC20(asset).balanceOf(address(this)) < requiredBalance) {
            revert InsufficientProfit();
        }

        uint256 repayment = amount + fee;
        if (pushRepayment) {
            _safeTransfer(asset, msg.sender, repayment);
        } else {
            _forceApprove(asset, msg.sender, repayment);
        }
    }

    function _runRoute(ExecutionPlan memory plan) private {
        uint256 currentAmount = plan.amount;

        for (uint256 i; i < plan.adapters.length; ++i) {
            address tokenIn = plan.path[i];
            address tokenOut = plan.path[i + 1];
            address adapter = plan.adapters[i];

            uint256 inputBefore = IBullxERC20(tokenIn).balanceOf(address(this));
            uint256 outputBefore = IBullxERC20(tokenOut).balanceOf(address(this));
            if (inputBefore < currentAmount) revert InsufficientLiquidity();

            _forceApprove(tokenIn, adapter, currentAmount);
            uint256 reportedOut = IBullxSwapAdapter(adapter).swap(
                tokenIn,
                tokenOut,
                currentAmount,
                plan.minAmountOut[i],
                plan.adapterData[i]
            );
            _forceApprove(tokenIn, adapter, 0);

            uint256 inputAfter = IBullxERC20(tokenIn).balanceOf(address(this));
            uint256 outputAfter = IBullxERC20(tokenOut).balanceOf(address(this));
            if (inputBefore - inputAfter != currentAmount) revert AdapterOutputMismatch();
            if (outputAfter < outputBefore) revert AdapterOutputMismatch();

            uint256 actualOut = outputAfter - outputBefore;
            if (actualOut < plan.minAmountOut[i] || reportedOut != actualOut) {
                revert AdapterOutputMismatch();
            }
            currentAmount = actualOut;
        }
    }

    function _validatePlan(ExecutionPlan calldata plan) private view {
        ProviderKind kind = providerKinds[plan.provider];
        if (kind == ProviderKind.NONE || plan.provider.code.length == 0) {
            revert ProviderNotAllowed();
        }
        if (!allowedAssets[plan.asset] || plan.asset.code.length == 0) {
            revert AssetNotAllowed();
        }
        if (
            plan.amount == 0 ||
            maxLoanPerAsset[plan.asset] == 0 ||
            plan.amount > maxLoanPerAsset[plan.asset] ||
            plan.minProfit == 0 ||
            plan.deadline <= block.timestamp ||
            plan.deadline > block.timestamp + maxDeadlineSeconds ||
            plan.adapters.length == 0 ||
            plan.adapters.length > MAX_ROUTE_STEPS ||
            plan.path.length != plan.adapters.length + 1 ||
            plan.minAmountOut.length != plan.adapters.length ||
            plan.adapterData.length != plan.adapters.length ||
            plan.path[0] != plan.asset ||
            plan.path[plan.path.length - 1] != plan.asset
        ) revert InvalidPlan();

        for (uint256 i; i < plan.adapters.length; ++i) {
            if (
                !allowedAdapters[plan.adapters[i]] ||
                plan.adapters[i].code.length == 0
            ) revert AdapterNotAllowed();
            if (
                plan.path[i] == address(0) ||
                plan.path[i + 1] == address(0) ||
                !allowedAssets[plan.path[i]] ||
                !allowedAssets[plan.path[i + 1]] ||
                plan.path[i] == plan.path[i + 1] ||
                plan.minAmountOut[i] == 0
            ) revert InvalidPlan();
        }
    }

    function _consumeQuota(address asset, uint256 amount) private {
        uint32 today = uint32(block.timestamp / 1 days);
        if (today != quotaDay) {
            quotaDay = today;
            dailyTradesUsed = 0;
        }
        if (today != assetQuotaDay[asset]) {
            assetQuotaDay[asset] = today;
            dailyVolumeUsedPerAsset[asset] = 0;
        }

        uint256 assetDailyLimit = dailyLoanLimitPerAsset[asset];
        uint256 assetDailyUsed = dailyVolumeUsedPerAsset[asset];
        if (
            assetDailyLimit == 0 ||
            assetDailyUsed > assetDailyLimit ||
            amount > assetDailyLimit - assetDailyUsed
        ) revert DailyLimitExceeded();
        if (dailyTradesUsed >= maxTradesPerDay) revert DailyTradeLimitExceeded();
        if (
            lastExecutionAt != 0 &&
            block.timestamp < lastExecutionAt + cooldownSeconds
        ) revert CooldownActive();

        dailyVolumeUsedPerAsset[asset] = assetDailyUsed + amount;
        dailyTradesUsed += 1;
        lastExecutionAt = block.timestamp;
    }

    function _safeTransfer(address token, address to, uint256 amount) private {
        (bool success, bytes memory result) =
            token.call(abi.encodeWithSelector(IBullxERC20.transfer.selector, to, amount));
        if (!success || (result.length != 0 && !abi.decode(result, (bool)))) {
            revert TokenCallFailed();
        }
    }

    function _forceApprove(address token, address spender, uint256 amount) private {
        (bool resetOk, bytes memory resetResult) =
            token.call(abi.encodeWithSelector(IBullxERC20.approve.selector, spender, 0));
        if (!resetOk || (resetResult.length != 0 && !abi.decode(resetResult, (bool)))) {
            revert TokenCallFailed();
        }

        (bool approveOk, bytes memory approveResult) =
            token.call(abi.encodeWithSelector(IBullxERC20.approve.selector, spender, amount));
        if (!approveOk || (approveResult.length != 0 && !abi.decode(approveResult, (bool)))) {
            revert TokenCallFailed();
        }
    }
}
