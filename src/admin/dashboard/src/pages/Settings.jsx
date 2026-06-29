function Settings() {
    return (
        <div>
            <h1 className="page-title">⚙️ Settings</h1>

            {/* Encryption Settings */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">🔐 Encryption Settings</h3>
                </div>
                <div className="form-group">
                    <label className="form-label">Default Algorithm</label>
                    <select className="form-input">
                        <option value="aes-256">AES-256-GCM (Recommended)</option>
                        <option value="3des">3DES-CBC (Legacy)</option>
                        <option value="dh-aes">ECC-AES-256 (Forward Secrecy)</option>
                    </select>
                </div>
                <div className="form-group">
                    <label className="form-label">ECC Curve</label>
                    <select className="form-input">
                        <option value="secp256k1">secp256k1 (256-bit)</option>
                    </select>
                </div>
                <div className="form-group">
                    <label className="form-label">Key Storage Path</label>
                    <input type="text" className="form-input" value="./keys" readOnly />
                </div>
            </div>

            {/* Server Configuration */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">🌐 Server Configuration</h3>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                        <label className="form-label">HTTP Port</label>
                        <input type="text" className="form-input" value="8080" readOnly />
                    </div>
                    <div className="form-group">
                        <label className="form-label">WebSocket Port</label>
                        <input type="text" className="form-input" value="8081" readOnly />
                    </div>
                </div>
            </div>

            {/* Database */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">📊 Database</h3>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div className="status-badge">
                        <span className="status-dot"></span>
                        MongoDB Connected
                    </div>
                    <span style={{ color: 'var(--text-secondary)' }}>
                        cluster0.5s1ijug.mongodb.net
                    </span>
                </div>
            </div>

            {/* Cloud Storage - Now Fully Configured */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">☁️ Cloud Storage</h3>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div className="status-badge">
                        <span className="status-dot"></span>
                        Cloudinary Connected
                    </div>
                    <span style={{ color: 'var(--text-secondary)' }}>
                        Cloud Name: difp3c5cq
                    </span>
                </div>
            </div>

            {/* System Info */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">ℹ️ System Information</h3>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
                    <div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>ECC Curve</div>
                        <div style={{ fontWeight: 600 }}>secp256k1</div>
                    </div>
                    <div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Key Size</div>
                        <div style={{ fontWeight: 600 }}>256-bit</div>
                    </div>
                    <div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Forward Secrecy</div>
                        <div style={{ fontWeight: 600, color: 'var(--accent-success)' }}>✅ Enabled</div>
                    </div>
                </div>
            </div>

            {/* CLI Commands */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">💻 CLI Commands</h3>
                </div>
                <div style={{ fontFamily: 'monospace', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Start the server</p>
                    <p style={{ color: 'var(--accent-success)' }}>npm start</p>
                    <br />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># View system status</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js status</p>
                    <br />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Test all algorithms</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js test-crypto</p>
                </div>
            </div>
        </div>
    )
}

export default Settings
