import { formatBytes } from '../utils/format'

function Dashboard({ stats, feedItems, addFeedItem }) {
    return (
        <div>
            <h1 className="page-title">📊 Encryption Monitoring Dashboard</h1>

            {/* Stats Grid */}
            <div className="stats-grid">
                <div className="stat-card">
                    <div className="stat-icon purple">🔐</div>
                    <div className="stat-value">{stats.keyGenerations || 0}</div>
                    <div className="stat-label">Keys Generated</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon cyan">📁</div>
                    <div className="stat-value">{stats.encryptions || 0}</div>
                    <div className="stat-label">Files Encrypted</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon green">✅</div>
                    <div className="stat-value">{(stats.encryptions || 0) + (stats.decryptions || 0)}</div>
                    <div className="stat-label">Transfers</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon yellow">📊</div>
                    <div className="stat-value">{formatBytes(stats.totalBytesEncrypted || 0)}</div>
                    <div className="stat-label">Data Encrypted</div>
                </div>
            </div>

            {/* Main Grid */}
            <div className="grid-2">
                {/* Recent Encryptions */}
                <div className="card">
                    <div className="card-header">
                        <h3 className="card-title">📋 Recent Encryptions</h3>
                    </div>
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>Time</th>
                                    <th>File</th>
                                    <th>Key Encrypt</th>
                                    <th>File Algo</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        No encryptions yet
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Live Feed */}
                <div className="card">
                    <div className="card-header">
                        <h3 className="card-title">🔴 Live Activity</h3>
                    </div>
                    <div className="live-feed">
                        {feedItems.map((item, index) => (
                            <div key={index} className="feed-item">
                                <div
                                    className="feed-icon"
                                    style={{
                                        background: `rgba(${item.color === 'green' ? '16, 185, 129' :
                                                item.color === 'blue' ? '99, 102, 241' :
                                                    '239, 68, 68'
                                            }, 0.1)`
                                    }}
                                >
                                    {item.icon}
                                </div>
                                <div className="feed-content">
                                    <div className="feed-title">{item.title}</div>
                                    <div className="feed-meta">{item.meta}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Algorithm Usage */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">🔒 Algorithm Usage</h3>
                </div>
                <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                    {stats.byAlgorithm && Object.keys(stats.byAlgorithm).length > 0 ? (
                        Object.entries(stats.byAlgorithm).map(([algo, count]) => (
                            <div key={algo} style={{
                                padding: '1rem',
                                background: 'var(--bg-secondary)',
                                borderRadius: '10px',
                                minWidth: '150px'
                            }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                                    {count}
                                </div>
                                <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                                    {algo}
                                </div>
                            </div>
                        ))
                    ) : (
                        <p style={{ color: 'var(--text-secondary)' }}>No encryption data yet</p>
                    )}
                </div>
            </div>
        </div>
    )
}

export default Dashboard
