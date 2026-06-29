import crypto from 'crypto';
import elliptic from 'elliptic';
const ec = new elliptic.ec('secp256k1');

console.log("=== CRYPTOGRAPHY BENCHMARK: ECC vs RSA ===");

function benchmarkRSA() {
    const start = process.hrtime.bigint();
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048, // Equivalent strength to ECC 256
    });
    const end = process.hrtime.bigint();
    return Number(end - start) / 1000000; // ms
}

function benchmarkECC() {
    const start = process.hrtime.bigint();
    const key = ec.genKeyPair();
    const end = process.hrtime.bigint();
    return Number(end - start) / 1000000; // ms
}

const rsaTime = benchmarkRSA();
const eccTime = benchmarkECC();

console.log(`RSA (2048-bit) Key Gen: ${rsaTime.toFixed(3)}ms`);
console.log(`ECC (secp256k1) Key Gen: ${eccTime.toFixed(3)}ms`);
console.log(`SPEEDUP: ${(rsaTime / eccTime).toFixed(1)}x faster`);
console.log("==========================================");