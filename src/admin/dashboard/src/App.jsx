import { useState, useEffect } from 'react'
import './App.css'

// Pages
import Dashboard from './pages/Dashboard'
import Encryption from './pages/Encryption'
import Keys from './pages/Keys'
import Transfers from './pages/Transfers'
import FileTransfer from './pages/FileTransfer'
import Proofs from './pages/Proofs'
import Settings from './pages/Settings'

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard')
  const [stats, setStats] = useState({
    keyGenerations: 0,
    encryptions: 0,
    decryptions: 0,
    totalBytesEncrypted: 0
  })
  const [feedItems, setFeedItems] = useState([
    { icon: '✅', title: 'System Ready', meta: 'ECC-FT is running', color: 'green' }
  ])

  const API_BASE = '/api'

  // Fetch stats on mount and periodically
  useEffect(() => {
    loadStats()
    const interval = setInterval(loadStats, 30000)
    return () => clearInterval(interval)
  }, [])

  const loadStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/stats`)
      const data = await res.json()
      if (data.success) {
        setStats(data.stats)
      }
    } catch (e) {
      console.error('Failed to load stats:', e)
    }
  }

  const addFeedItem = (icon, title, meta, color = 'green') => {
    setFeedItems(prev => [{ icon, title, meta, color }, ...prev].slice(0, 10))
  }

  const refreshData = () => {
    loadStats()
    addFeedItem('🔄', 'Data Refreshed', new Date().toLocaleTimeString(), 'blue')
  }

  const navItems = [
    { id: 'dashboard', icon: '📊', label: 'Dashboard' },
    { id: 'file-transfer', icon: '📨', label: 'Send & Receive' },
    { id: 'encryption', icon: '🔒', label: 'Encryption' },
    { id: 'keys', icon: '🔑', label: 'Key Management' },
    { id: 'transfers', icon: '📤', label: 'Transfer History' },
    { id: 'proofs', icon: '📋', label: 'Proofs & Audit' },
    { id: 'settings', icon: '⚙️', label: 'Settings' }
  ]

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard stats={stats} feedItems={feedItems} addFeedItem={addFeedItem} />
      case 'file-transfer':
        return <FileTransfer addFeedItem={addFeedItem} />
      case 'encryption':
        return <Encryption />
      case 'keys':
        return <Keys addFeedItem={addFeedItem} onRefreshStats={loadStats} />
      case 'transfers':
        return <Transfers />
      case 'proofs':
        return <Proofs addFeedItem={addFeedItem} />
      case 'settings':
        return <Settings />
      default:
        return <Dashboard stats={stats} feedItems={feedItems} addFeedItem={addFeedItem} />
    }
  }

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="logo">
          <div className="logo-icon">🔐</div>
          <span className="logo-text">ECC-FT</span>
        </div>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <div className="status-badge">
            <span className="status-dot"></span>
            System Online
          </div>
          <button className="btn btn-secondary" onClick={refreshData}>
            🔄 Refresh
          </button>
        </div>
      </header>

      <div className="main-container">
        {/* Sidebar */}
        <aside className="sidebar">
          {navItems.map(item => (
            <button
              key={item.id}
              className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
              onClick={() => setCurrentPage(item.id)}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </aside>

        {/* Content */}
        <main className="content">
          {renderPage()}
        </main>
      </div>
    </div>
  )
}

export default App
