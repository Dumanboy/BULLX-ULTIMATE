import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyOpportunity, evaluateStrategyOpportunity, strategyRegistry } from '../src/strategy-engine.mjs';
const uniPool='0x1111111111111111111111111111111111111111';
const sushiPool='0x2222222222222222222222222222222222222222';
const profitable = {
  pair:'WETH/USDC', inputToken:'USDC', outputToken:'WETH', inputAmount:'1000',
  positiveNet:true, profitability:'ESTIMATED_NET_PROFIT', netProfitUsd:'3.25', netProfitPercent:'0.24',
  buy:{dex:'Uniswap V3',pool:uniPool,feeTier:500,tokenIn:'USDC',tokenOut:'WETH',chainId:42161},
  sell:{dex:'SushiSwap V2',pool:sushiPool,version:'v2',tokenIn:'WETH',tokenOut:'USDC',chainId:42161}
};
test('Manuel strategy classified only on Arbitrum with explicit route metadata',()=>{
  assert.equal(classifyOpportunity(profitable,{chain:'42161'}),'MANUEL_AAVE_V3_UNISWAP_V3_SUSHISWAP_V2');
  assert.equal(classifyOpportunity(profitable,{chain:'base'}),'CROSS_DEX');
  assert.equal(classifyOpportunity({...profitable,buy:{...profitable.buy,feeTier:2500}},{chain:'42161'}),'CROSS_DEX');
});
test('Manuel strategy keeps positive net profit filter',()=>{
  assert.equal(evaluateStrategyOpportunity(profitable,{chain:'42161',minNetProfitUsd:1,minNetProfitPercent:0.1}).eligible,true);
  assert.equal(evaluateStrategyOpportunity({...profitable,positiveNet:false},{chain:'42161'}).eligible,false);
});
test('strategy registry reports both Nadir and Manuel integrations as quote-only',()=>{
  const rows=Object.fromEntries(strategyRegistry().map(x=>[x.id,x]));
  assert.equal(rows.nadirAliCompat.mode,'quote-only');
  assert.equal(rows.manuelFlashArb.mode,'quote-only');
});
