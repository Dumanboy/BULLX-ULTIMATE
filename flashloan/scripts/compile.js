'use strict';

const fs = require('node:fs');
const path = require('node:path');
const solc = require('solc');

const root = path.resolve(__dirname, '..');
const sourceDir = path.join(root, 'contracts');
const files = [
  'BullxMultiProviderFlashExecutor.sol',
  'BullxUniswapV2FlashSwapExecutor.sol',
  'adapters/BullxUniswapV3Adapter.sol',
];
const sources = {};

for (const relativePath of files) {
  const absolutePath = path.join(sourceDir, relativePath);
  sources[relativePath] = { content: fs.readFileSync(absolutePath, 'utf8') };
}

const input = {
  language: 'Solidity',
  sources,
  settings: {
    optimizer: { enabled: true, runs: 300 },
    viaIR: true,
    outputSelection: {
      '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] },
    },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));
const diagnostics = output.errors || [];
for (const item of diagnostics) {
  const line = item.formattedMessage || item.message;
  if (item.severity === 'error') process.stderr.write(line + '\n');
  else process.stdout.write(line + '\n');
}
if (diagnostics.some((item) => item.severity === 'error')) process.exit(1);

const artifactDir = path.join(root, 'artifacts');
fs.mkdirSync(artifactDir, { recursive: true });
for (const [sourcePath, contracts] of Object.entries(output.contracts || {})) {
  for (const [contractName, artifact] of Object.entries(contracts)) {
    fs.writeFileSync(
      path.join(artifactDir, contractName + '.json'),
      JSON.stringify({
        contractName,
        sourceName: sourcePath,
        abi: artifact.abi,
        bytecode: '0x' + artifact.evm.bytecode.object,
        deployedBytecode: '0x' + artifact.evm.deployedBytecode.object,
      }, null, 2)
    );
  }
}
process.stdout.write('BULLX flash-loan and V2 flash-swap Solidity compilation succeeded.\n');
