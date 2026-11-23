import {createPublicClient,createWalletClient,getAddress,http,isAddress,defineChain,type Hex} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {irukaLedgerAbi} from '../../src/shared/irukaLedgerAbi.ts';
import {irukaLedgerBytecode} from './irukaLedgerBytecode.ts';
// Deploys IrukaLedger. Needs explicit --confirm so a stray run never spends gas.
// DEPLOYER_KEY signs; KEEPER_ADDRESS commits checkpoints; TREASURY_ADDRESS receives purchases.
const env=process.env;
if(!process.argv.includes('--confirm'))throw new Error('Usage: DEPLOYER_KEY=… KEEPER_ADDRESS=… TREASURY_ADDRESS=… [GIWA_RPC_URL=…] node --experimental-strip-types scripts/chain/deploy-ledger.ts --confirm');
const key=env.DEPLOYER_KEY?.trim();
if(!key||!/^0x[0-9a-fA-F]{64}$/.test(key))throw new Error('DEPLOYER_KEY must be a 32-byte hex key');
for(const name of ['KEEPER_ADDRESS','TREASURY_ADDRESS'])if(!isAddress(env[name]?.trim()??''))throw new Error(`${name} must be an address`);
const rpcUrl=env.GIWA_RPC_URL?.trim()||'https://sepolia-rpc.giwa.io',chainId=Number(env.GIWA_CHAIN_ID??91342);
const chain=defineChain({id:chainId,name:'GIWA',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:{default:{http:[rpcUrl]}}});
const account=privateKeyToAccount(key as Hex);
const wallet=createWalletClient({chain,account,transport:http(rpcUrl)}),client=createPublicClient({chain,transport:http(rpcUrl)});
const hash=await wallet.deployContract({abi:irukaLedgerAbi,bytecode:irukaLedgerBytecode,args:[getAddress(env.KEEPER_ADDRESS!.trim()),getAddress(env.TREASURY_ADDRESS!.trim())]});
const receipt=await client.waitForTransactionReceipt({hash});
if(receipt.status!=='success'||!receipt.contractAddress)throw new Error('deployment failed');
console.log(JSON.stringify({contract:receipt.contractAddress,txHash:hash,blockNumber:receipt.blockNumber.toString(),chainId,deployer:account.address}));
