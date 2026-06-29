import { useState, useEffect } from 'react';

function Encryption() {
    const [benchmark, setBenchmark] = useState(null);
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(false);
    const [demoStatus, setDemoStatus] = useState('idle');

    useEffect(() => {
        fetch('http://localhost:8080/api/performance')
            .then(res => res.json())
            .then(data => setBenchmark(data))
            .catch(err => console.error("Benchmark fetch failed", err));
    }, []);

    const runDemoEncryption = async () => {
        setLoading(true);
        setDemoStatus('running');
        setLogs([]);
        
        try {
            // 1. Generate a demo key pair
            const keyRes = await fetch('http://localhost:8080/api/keys/generate', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ecc-secret-key-123'
                },
                body: JSON.stringify({ name: 'DemoUser', passphrase: 'demo' })
            });
            const keyData = await keyRes.json();
            
            setLogs(prev => [...prev, `[INIT] Generated temporary ECC key pair for ${keyData.name}`]);

            // 2. Create a dummy file blob
            const blob = new Blob(["This is a secure test message content."], { type: "text/plain" });
            const formData = new FormData();
            formData.append('file', blob, 'demo-test.txt');
            formData.append('recipientKey', keyData.publicKey);
            formData.append('algorithm', 'aes-256');
            formData.append('sender', 'DemoUI');

            // 3. Encrypt it
            const encRes = await fetch('http://localhost:8080/api/encrypt', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer ecc-secret-key-123'
                },
                body: formData
            });
            
            const encData = await encRes.json();
            
            if (encData.success && encData.proof) {
                 // Extract logs from proof or steps if available
                 if (encData.proof.logs) {
                     setLogs(prev => [...prev, ...encData.proof.logs]);
                 } else if (encData.proof.steps) {
                     // Fallback if direct logs array isn't top level, check key encryption step
                     const keyStep = encData.proof.steps.find(s => s.action === 'ECC Key Encryption');
                     if (keyStep && keyStep.logs) {
                         setLogs(prev => [...prev, ...keyStep.logs]);
                     }
                 }
                 setLogs(prev => [...prev, `[SUCCESS] File encrypted: ${encData.encryptedFile}`]);
            }
            
            setDemoStatus('complete');
        } catch (error) {
            console.error(error);
            setLogs(prev => [...prev, `[ERROR] ${error.message}`]);
            setDemoStatus('error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div>
            <h1 className="page-title">🔒 File Encryption & Performance</h1>

            {/* Time Warning / Savings */}
            {benchmark && (
                <div className="card" style={{ borderColor: 'var(--accent-success)' }}>
                    <div className="card-header">
                        <h3 className="card-title">⚡ ECC Efficiency Analysis</h3>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', textAlign: 'center' }}>
                        <div style={{ padding: '1rem', background: 'rgba(0,255,0,0.1)', borderRadius: '8px' }}>
                            <h4>ECC Key Gen</h4>
                            <span style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{benchmark.eccTime} ms</span>
                        </div>
                        <div style={{ padding: '1rem', background: 'rgba(255,0,0,0.1)', borderRadius: '8px' }}>
                            <h4>RSA Key Gen</h4>
                            <span style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{benchmark.rsaTime} ms</span>
                        </div>
                        <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                            <h4>Time Saved</h4>
                            <span style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--accent-success)' }}>
                                {benchmark.speedup}x Faster
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* Live Interactive Demo */}
            <div className="card">
                <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 className="card-title">🔬 Real-time Key Encryption Inspection</h3>
                    <button 
                        className="btn btn-primary" 
                        onClick={runDemoEncryption}
                        disabled={loading}
                        style={{ padding: '0.5rem 1rem', background: 'var(--accent-primary)', border: 'none', borderRadius: '4px', color: 'white', cursor: 'pointer' }}
                    >
                        {loading ? 'Running Test...' : 'Start Encryption Demo'}
                    </button>
                </div>
                
                <div style={{ 
                    fontFamily: 'monospace', 
                    background: '#1a1a1a', 
                    color: '#00ff00', 
                    padding: '1rem', 
                    borderRadius: '8px',
                    minHeight: '200px',
                    maxHeight: '300px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap'
                }}>
                    {logs.length === 0 ? (
                        <span style={{ color: '#666' }}>// Click 'Start Encryption Demo' to see internal ECC operations...</span>
                    ) : (
                        logs.map((log, i) => (
                            <div key={i} style={{ marginBottom: '4px' }}>{log.message || log}</div>
                        ))
                    )}
                </div>
            </div>

            {/* Encryption Workflow */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">Encryption Workflow</h3>
                </div>
                <div className="encryption-visual">
                    <div className="encryption-step">
                        <div className="step-icon">1️⃣</div>
                        <div>
                            <strong>Select File</strong>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                                Choose file to encrypt
                            </p>
                        </div>
                    </div>
                    <div className="encryption-step">
                        <div className="step-icon">2️⃣</div>
                        <div>
                            <strong>ECC Key Encryption</strong>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                                Encrypt symmetric key with ECC (secp256k1)
                            </p>
                        </div>
                    </div>
                    <div className="encryption-step">
                        <div className="step-icon">3️⃣</div>
                        <div>
                            <strong>File Encryption</strong>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                                AES-256-GCM / 3DES / ECC-AES-256
                            </p>
                        </div>
                    </div>
                    <div className="encryption-step">
                        <div className="step-icon">4️⃣</div>
                        <div>
                            <strong>Generate Proof</strong>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                                Create encryption certificate with forward secrecy
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Supported Algorithms */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">📊 Supported Algorithms</h3>
                </div>
                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Algorithm</th>
                                <th>Key Encryption</th>
                                <th>Key Size</th>
                                <th>Forward Secrecy</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td><span className="badge badge-success">AES-256-GCM</span></td>
                                <td>ECC (secp256k1)</td>
                                <td>256-bit</td>
                                <td>✅ Yes</td>
                                <td><span className="badge badge-success">Recommended</span></td>
                            </tr>
                            <tr>
                                <td><span className="badge badge-info">3DES-CBC</span></td>
                                <td>ECC (secp256k1)</td>
                                <td>168-bit</td>
                                <td>✅ Yes</td>
                                <td><span className="badge badge-warning">Legacy</span></td>
                            </tr>
                            <tr>
                                <td><span className="badge badge-info">ECC-AES-256</span></td>
                                <td>ECC (ECDH)</td>
                                <td>256-bit</td>
                                <td>✅ Yes</td>
                                <td><span className="badge badge-success">High Security</span></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            {/* CLI Commands */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">💻 CLI Commands</h3>
                </div>
                <div style={{ fontFamily: 'monospace', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Encrypt a file</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js encrypt myfile.txt --recipient "Alice" --algo aes-256</p>
                    <br />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Decrypt a file</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js decrypt myfile.txt.enc --key "MyKey"</p>
                </div>
            </div>
        </div>
    )
}

export default Encryption
