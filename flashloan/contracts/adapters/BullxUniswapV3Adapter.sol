// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAdapterERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function approve(address spender, uint256 value) external returns (bool);
}

interface IUniswapV3SwapRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(ExactInputSingleParams calldata params)
        external
        payable
        returns (uint256 amountOut);
}

/// @notice Single-hop V3 adapter; deploy a separate instance per trusted router.
contract BullxUniswapV3Adapter {
    address public immutable executor;
    IUniswapV3SwapRouter public immutable router;

    error Unauthorized();
    error InvalidSwap();
    error TokenCallFailed();

    constructor(address executor_, address router_) {
        if (
            executor_ == address(0) ||
            router_ == address(0) ||
            executor_.code.length == 0 ||
            router_.code.length == 0
        ) revert InvalidSwap();
        executor = executor_;
        router = IUniswapV3SwapRouter(router_);
    }

    function swap(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        bytes calldata adapterData
    ) external returns (uint256 amountOut) {
        if (msg.sender != executor) revert Unauthorized();
        if (
            tokenIn == address(0) ||
            tokenOut == address(0) ||
            tokenIn == tokenOut ||
            amountIn == 0 ||
            minAmountOut == 0
        ) revert InvalidSwap();

        (uint24 fee, uint256 deadline) = abi.decode(adapterData, (uint24, uint256));
        if (
            fee == 0 ||
            deadline < block.timestamp ||
            deadline > block.timestamp + 900
        ) revert InvalidSwap();

        uint256 inputBefore = IAdapterERC20(tokenIn).balanceOf(address(this));
        _safeTransferFrom(tokenIn, msg.sender, address(this), amountIn);
        if (
            IAdapterERC20(tokenIn).balanceOf(address(this)) - inputBefore != amountIn
        ) revert InvalidSwap();

        _forceApprove(tokenIn, address(router), amountIn);
        amountOut = router.exactInputSingle(
            IUniswapV3SwapRouter.ExactInputSingleParams({
                tokenIn: tokenIn,
                tokenOut: tokenOut,
                fee: fee,
                recipient: msg.sender,
                deadline: deadline,
                amountIn: amountIn,
                amountOutMinimum: minAmountOut,
                sqrtPriceLimitX96: 0
            })
        );
        _forceApprove(tokenIn, address(router), 0);

        uint256 inputAfter = IAdapterERC20(tokenIn).balanceOf(address(this));
        if (inputAfter != inputBefore) revert InvalidSwap();
        if (amountOut < minAmountOut) revert InvalidSwap();
    }

    function _safeTransferFrom(address token, address from, address to, uint256 amount) private {
        (bool success, bytes memory result) =
            token.call(abi.encodeWithSelector(IAdapterERC20.transferFrom.selector, from, to, amount));
        if (!success || (result.length != 0 && !abi.decode(result, (bool)))) {
            revert TokenCallFailed();
        }
    }

    function _forceApprove(address token, address spender, uint256 amount) private {
        (bool resetOk, bytes memory resetResult) =
            token.call(abi.encodeWithSelector(IAdapterERC20.approve.selector, spender, 0));
        if (!resetOk || (resetResult.length != 0 && !abi.decode(resetResult, (bool)))) {
            revert TokenCallFailed();
        }

        (bool approveOk, bytes memory approveResult) =
            token.call(abi.encodeWithSelector(IAdapterERC20.approve.selector, spender, amount));
        if (!approveOk || (approveResult.length != 0 && !abi.decode(approveResult, (bool)))) {
            revert TokenCallFailed();
        }
    }
}
