/**
 * Format bytes to human readable size
 */
export function formatBytes(bytes) {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

/**
 * Format date to locale string
 */
export function formatDate(dateString) {
    if (!dateString) return 'N/A'
    return new Date(dateString).toLocaleString()
}

/**
 * Truncate string with ellipsis
 */
export function truncate(str, length = 16) {
    if (!str) return 'N/A'
    if (str.length <= length) return str
    return str.substring(0, length) + '...'
}
