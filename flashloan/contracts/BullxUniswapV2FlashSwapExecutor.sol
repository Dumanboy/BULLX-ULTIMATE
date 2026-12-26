// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IBullxV2Token {
    function balanceOf(address account) external view returns (uint256);
    function approve(address spender, uint256 amount) external returns (bool);
    function transfer(address recipient, uint256 amount) external returns (bool);
}
interface IBullxV2Factory {
    function getPair(address tokenA, address tokenB) external view returns (address pair);
}
interface IBullxV2Pair {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function swap(uint256 amount0Out, uint256 amount1Out, address to, bytes calldata data) external;
}
interface IBullxV2Router {
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);
}

/// @title BULLX Uniswap-V2-style Flash-Swap Executor
/// @notice Borrows one asset from an allowlisted V2 pair, trades through two allowlisted routers,
///         repays the same asset plus the configured pair fee, and transfers surplus to a fixed recipient.
/// @dev Separate from Aave/ERC-3156 flash loans. Configure fee ratios from verified factory pair math,
///      test on a fork, and obtain an independent audit before any production deployment.
contract BullxUniswapV2FlashSwapExecutor {
    struct FactoryConfig {
        bool enabled;
        uint32 feeNumerator;
        uint32 feeDenominator;
    }

    address public owner;
    address public pendingOwner;
    address public immutable profitRecipient;
    bool public paused;
    bool private executing;
    bool private callbackSeen;

    mapping(address => bool) public operators;
    mapping(address => bool) public allowedRouters;
    mapping(address => bool) public allowedAssets;
    mapping(address => FactoryConfig) public factories;
    mapping(address => uint256) public maxAmountPerAsset;
    mapping(address => uint256) public dailyAmountLimitPerAsset;
    mapping(address => uint256) public dailyAmountUsedPerAsset;
    mapping(address => uint32) public maxTradesPerDayPerAsset;
    mapping(address => uint32) public dailyTradesUsedPerAsset;
    mapping(address => uint32) private assetQuotaDay;
    mapping(address => uint32) public cooldownSecondsPerAsset;
    mapping(address => uint256) public lastTradeAtPerAsset;

    address private pendingPair;
    address private pendingFactory;
    address private pendingBuyRouter;
    address private pendingSellRouter;
    address private pendingAsset;
    address private pendingIntermediate;
    uint256 private pendingAmount;
    uint256 private pendingBaseline;
    uint256 private pendingMinIntermediateOut;
    uint256 private pendingMinFinalOut;
    uint256 private pendingMinProfit;
    uint256 private pendingDeadline;
    bytes32 private pendingPlanHash;
    uint256 private lastProfit;

    error Unauthorized();
    error Paused();
    error Busy();
    error InvalidConfiguration();
    error InvalidPlan();
    error PairNotAuthorized();
    error CallbackNotAuthorized();
    error CallbackMissing();
    error InsufficientOutput();
    error TokenCallFailed();

    event OwnershipTransferStarted(address indexed owner, address indexed pendingOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event OperatorUpdated(address indexed operator, bool allowed);
    event RouterUpdated(address indexed router, bool allowed);
    event AssetUpdated(address indexed asset, bool allowed);
    event AssetLimitsUpdated(address indexed asset, uint256 maxAmount, uint256 dailyAmountLimit, uint32 maxTradesPerDay, uint32 cooldownSeconds);
    event FactoryUpdated(address indexed factory, bool enabled, uint32 feeNumerator, uint32 feeDenominator);
    event PauseUpdated(bool paused);
    event V2FlashSwapExecuted(
        address indexed pair,
        address indexed borrowedAsset,
        address indexed intermediateAsset,
        uint256 amountBorrowed,
        uint256 repayment,
        uint256 profit
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }
    modifier onlyOperator() {
        if (msg.sender != owner && !operators[msg.sender]) revert Unauthorized();
        _;
    }
    modifier whenIdle() {
        if (executing) revert Busy();
        _;
    }

    constructor(address profitRecipient_) {
        if (profitRecipient_ == address(0)) revert InvalidConfiguration();
        owner = msg.sender;
        profitRecipient = profitRecipient_;
        paused = true;
        emit OwnershipTransferred(address(0), msg.sender);
        emit PauseUpdated(true);
    }

    function transferOwnership(address nextOwner) external onlyOwner whenIdle {
        if (nextOwner == address(0) || nextOwner == owner) revert InvalidConfiguration();
        pendingOwner = nextOwner;
        emit OwnershipTransferStarted(owner, nextOwner);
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

    function setRouter(address router, bool allowed) external onlyOwner whenIdle {
        if (router == address(0) || (allowed && router.code.length == 0)) revert InvalidConfiguration();
        allowedRouters[router] = allowed;
        emit RouterUpdated(router, allowed);
    }

    function setAsset(address asset, bool allowed) external onlyOwner whenIdle {
        if (asset == address(0) || (allowed && asset.code.length == 0)) revert InvalidConfiguration();
        allowedAssets[asset] = allowed;
        if (!allowed) {
            maxAmountPerAsset[asset] = 0;
            dailyAmountLimitPerAsset[asset] = 0;
            maxTradesPerDayPerAsset[asset] = 0;
            dailyAmountUsedPerAsset[asset] = 0;
            dailyTradesUsedPerAsset[asset] = 0;
            cooldownSecondsPerAsset[asset] = 0;
            lastTradeAtPerAsset[asset] = 0;
        }
        emit AssetUpdated(asset, allowed);
    }

    /// @notice Configure per-token base-unit limits. No token can be traded until these are set.
    function setAssetLimits(
        address asset,
        uint256 maxAmount,
        uint256 dailyAmountLimit,
        uint32 maxTradesPerDay,
        uint32 cooldownSeconds
    ) external onlyOwner whenIdle {
        if (
            asset == address(0) ||
            !allowedAssets[asset] ||
            asset.code.length == 0 ||
            maxAmount == 0 ||
            dailyAmountLimit < maxAmount ||
            maxTradesPerDay == 0
        ) revert InvalidConfiguration();
        maxAmountPerAsset[asset] = maxAmount;
        dailyAmountLimitPerAsset[asset] = dailyAmountLimit;
        maxTradesPerDayPerAsset[asset] = maxTradesPerDay;
        cooldownSecondsPerAsset[asset] = cooldownSeconds;
        emit AssetLimitsUpdated(asset, maxAmount, dailyAmountLimit, maxTradesPerDay, cooldownSeconds);
    }

    function _consumeQuota(address asset, uint256 amount) private {
        uint32 today = uint32(block.timestamp / 1 days);
        if (today != assetQuotaDay[asset]) {
            assetQuotaDay[asset] = today;
            dailyAmountUsedPerAsset[asset] = 0;
            dailyTradesUsedPerAsset[asset] = 0;
        }
        uint256 maxAmount = maxAmountPerAsset[asset];
        uint256 dailyLimit = dailyAmountLimitPerAsset[asset];
        uint256 used = dailyAmountUsedPerAsset[asset];
        uint32 maxTrades = maxTradesPerDayPerAsset[asset];
        if (
            maxAmount == 0 ||
            dailyLimit == 0 ||
            maxTrades == 0 ||
            amount == 0 ||
            amount > maxAmount ||
            used > dailyLimit ||
            amount > dailyLimit - used
        ) revert InvalidPlan();
        if (dailyTradesUsedPerAsset[asset] >= maxTrades) revert InvalidPlan();
        uint32 cooldown = cooldownSecondsPerAsset[asset];
        uint256 lastTrade = lastTradeAtPerAsset[asset];
        if (lastTrade != 0 && block.timestamp < lastTrade + cooldown) revert InvalidPlan();
        dailyAmountUsedPerAsset[asset] = used + amount;
        dailyTradesUsedPerAsset[asset] += 1;
        lastTradeAtPerAsset[asset] = block.timestamp;
    }

    /// @dev The ratio must match the configured factory's actual swap fee (e.g. 997/1000 or 9975/10000).
    function setFactory(address factory, uint32 feeNumerator, uint32 feeDenominator, bool enabled)
        external onlyOwner whenIdle
    {
        if (
            factory == address(0) || (enabled && factory.code.length == 0) ||
            feeNumerator == 0 || feeDenominator <= feeNumerator || feeDenominator > 1_000_000
        ) revert InvalidConfiguration();
        factories[factory] = FactoryConfig(enabled, feeNumerator, feeDenominator);
        emit FactoryUpdated(factory, enabled, feeNumerator, feeDenominator);
    }

    /// @notice Start an atomic V2 pair flash swap followed by two router swaps.
    /// @param pair Canonical pair for borrowedAsset/intermediateAsset in factory.
    /// @param buyRouter Router for borrowedAsset -> intermediateAsset.
    /// @param sellRouter Router for intermediateAsset -> borrowedAsset.
    /// @param minIntermediateOut Minimum output of the first leg.
    /// @param minFinalOut Minimum final output; must cover pair repayment plus minProfit.
    function start(
        address factory,
        address pair,
        address buyRouter,
        address sellRouter,
        address borrowedAsset,
        address intermediateAsset,
        uint256 amount,
        uint256 minIntermediateOut,
        uint256 minFinalOut,
        uint256 minProfit,
        uint256 deadline
    ) external onlyOperator whenIdle returns (uint256 profit) {
        if (paused) revert Paused();
        FactoryConfig memory config = factories[factory];
        if (!config.enabled || !allowedRouters[buyRouter] || !allowedRouters[sellRouter]) revert InvalidConfiguration();
        if (
            pair == address(0) || pair.code.length == 0 || amount == 0 ||
            borrowedAsset == address(0) || intermediateAsset == address(0) || borrowedAsset == intermediateAsset ||
            !allowedAssets[borrowedAsset] || !allowedAssets[intermediateAsset] ||
            deadline < block.timestamp || deadline > block.timestamp + 300
        ) revert InvalidPlan();

        address token0 = IBullxV2Pair(pair).token0();
        address token1 = IBullxV2Pair(pair).token1();
        if (
            !((token0 == borrowedAsset && token1 == intermediateAsset) ||
              (token1 == borrowedAsset && token0 == intermediateAsset)) ||
            IBullxV2Factory(factory).getPair(token0, token1) != pair
        ) revert PairNotAuthorized();

        uint256 requiredRepayment = _ceilDiv(amount * config.feeDenominator, config.feeNumerator);
        if (minFinalOut < requiredRepayment + minProfit) revert InvalidPlan();
        _consumeQuota(borrowedAsset, amount);

        pendingPair = pair;
        pendingFactory = factory;
        pendingBuyRouter = buyRouter;
        pendingSellRouter = sellRouter;
        pendingAsset = borrowedAsset;
        pendingIntermediate = intermediateAsset;
        pendingAmount = amount;
        pendingBaseline = IBullxV2Token(borrowedAsset).balanceOf(address(this));
        pendingMinIntermediateOut = minIntermediateOut;
        pendingMinFinalOut = minFinalOut;
        pendingMinProfit = minProfit;
        pendingDeadline = deadline;
        callbackSeen = false;
        lastProfit = 0;

        bytes memory data = abi.encode(
            factory, pair, buyRouter, sellRouter, borrowedAsset, intermediateAsset,
            amount, minIntermediateOut, minFinalOut, minProfit, deadline
        );
        pendingPlanHash = keccak256(data);
        executing = true;

        uint256 amount0Out = borrowedAsset == token0 ? amount : 0;
        uint256 amount1Out = borrowedAsset == token1 ? amount : 0;
        IBullxV2Pair(pair).swap(amount0Out, amount1Out, address(this), data);

        if (!callbackSeen) revert CallbackMissing();
        profit = lastProfit;
        _clearPending();
    }

    /// @notice Canonical Uniswap/Sushi-style V2 callback.
    function uniswapV2Call(address sender, uint256 amount0, uint256 amount1, bytes calldata data) external {
        _handleV2Callback(sender, amount0, amount1, data);
    }

    /// @notice PancakeSwap V2 uses the same callback shape under this selector.
    function pancakeCall(address sender, uint256 amount0, uint256 amount1, bytes calldata data) external {
        _handleV2Callback(sender, amount0, amount1, data);
    }

    function _handleV2Callback(address sender, uint256 amount0, uint256 amount1, bytes calldata data) private {
        if (!executing || callbackSeen || msg.sender != pendingPair || sender != address(this)) {
            revert CallbackNotAuthorized();
        }
        if (keccak256(data) != pendingPlanHash) revert CallbackNotAuthorized();
        if ((amount0 == 0) == (amount1 == 0)) revert InvalidPlan();

        address token0 = IBullxV2Pair(msg.sender).token0();
        address token1 = IBullxV2Pair(msg.sender).token1();
        if (
            IBullxV2Factory(pendingFactory).getPair(token0, token1) != msg.sender ||
            !((token0 == pendingAsset && token1 == pendingIntermediate) ||
              (token1 == pendingAsset && token0 == pendingIntermediate))
        ) revert PairNotAuthorized();

        bool expectedToken0 = pendingAsset == token0;
        bool correctSide = expectedToken0
            ? (amount0 == pendingAmount && amount1 == 0)
            : (amount1 == pendingAmount && amount0 == 0);
        if (!correctSide || block.timestamp > pendingDeadline) revert InvalidPlan();
        uint256 borrowed = expectedToken0 ? amount0 : amount1;

        address[] memory buyPath = new address[](2);
        buyPath[0] = pendingAsset;
        buyPath[1] = pendingIntermediate;
        _safeApprove(pendingAsset, pendingBuyRouter, borrowed);
        uint256[] memory firstAmounts = IBullxV2Router(pendingBuyRouter).swapExactTokensForTokens(
            borrowed, pendingMinIntermediateOut, buyPath, address(this), pendingDeadline
        );
        _safeApprove(pendingAsset, pendingBuyRouter, 0);
        if (firstAmounts.length != 2) revert InsufficientOutput();
        uint256 intermediateOut = firstAmounts[1];
        if (intermediateOut < pendingMinIntermediateOut) revert InsufficientOutput();

        address[] memory sellPath = new address[](2);
        sellPath[0] = pendingIntermediate;
        sellPath[1] = pendingAsset;
        _safeApprove(pendingIntermediate, pendingSellRouter, intermediateOut);
        uint256[] memory secondAmounts = IBullxV2Router(pendingSellRouter).swapExactTokensForTokens(
            intermediateOut, pendingMinFinalOut, sellPath, address(this), pendingDeadline
        );
        _safeApprove(pendingIntermediate, pendingSellRouter, 0);
        if (secondAmounts.length != 2) revert InsufficientOutput();
        uint256 finalOut = secondAmounts[1];

        FactoryConfig memory config = factories[pendingFactory];
        uint256 repayment = _ceilDiv(pendingAmount * config.feeDenominator, config.feeNumerator);
        uint256 balanceAfter = IBullxV2Token(pendingAsset).balanceOf(address(this));
        if (finalOut < repayment + pendingMinProfit || balanceAfter < pendingBaseline + repayment + pendingMinProfit) {
            revert InsufficientOutput();
        }

        uint256 profit = balanceAfter - pendingBaseline - repayment;
        _safeTransfer(pendingAsset, msg.sender, repayment);
        if (profit != 0) _safeTransfer(pendingAsset, profitRecipient, profit);
        lastProfit = profit;
        callbackSeen = true;
        emit V2FlashSwapExecuted(msg.sender, pendingAsset, pendingIntermediate, pendingAmount, repayment, profit);
    }

    function _clearPending() private {
        pendingPair = address(0);
        pendingFactory = address(0);
        pendingBuyRouter = address(0);
        pendingSellRouter = address(0);
        pendingAsset = address(0);
        pendingIntermediate = address(0);
        pendingAmount = 0;
        pendingBaseline = 0;
        pendingMinIntermediateOut = 0;
        pendingMinFinalOut = 0;
        pendingMinProfit = 0;
        pendingDeadline = 0;
        pendingPlanHash = bytes32(0);
        callbackSeen = false;
        executing = false;
    }

    function _ceilDiv(uint256 numerator, uint256 denominator) private pure returns (uint256) {
        if (denominator == 0) revert InvalidConfiguration();
        return numerator == 0 ? 0 : ((numerator - 1) / denominator) + 1;
    }

    function _safeApprove(address token, address spender, uint256 amount) private {
        _callOptionalReturn(token, abi.encodeWithSelector(IBullxV2Token.approve.selector, spender, 0));
        if (amount != 0) _callOptionalReturn(token, abi.encodeWithSelector(IBullxV2Token.approve.selector, spender, amount));
    }

    function _safeTransfer(address token, address recipient, uint256 amount) private {
        _callOptionalReturn(token, abi.encodeWithSelector(IBullxV2Token.transfer.selector, recipient, amount));
    }

    function _callOptionalReturn(address token, bytes memory data) private {
        (bool success, bytes memory result) = token.call(data);
        if (!success || (result.length != 0 && !abi.decode(result, (bool)))) revert TokenCallFailed();
    }
}
