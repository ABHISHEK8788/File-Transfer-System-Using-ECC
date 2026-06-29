/**
 * Visual Configuration
 * CLI display and visualization settings
 */

export const visualConfig = {
    // Progress Display
    progress: {
        barWidth: 30,
        refreshRate: 100, // ms
        showSpeed: true,
        showEta: true,
        showPercentage: true
    },

    // Verbosity Levels
    verbosity: {
        quiet: 1,      // Minimal output
        standard: 2,   // Default
        verbose: 3,    // Detailed
        debug: 4       // Everything
    },

    // Colors (for chalk)
    colors: {
        success: 'green',
        error: 'red',
        warning: 'yellow',
        info: 'cyan',
        muted: 'gray',
        highlight: 'magenta',
        progress: 'green',
        key: 'yellow',
        file: 'blue'
    },

    // Icons
    icons: {
        success: '✅',
        error: '❌',
        warning: '⚠️',
        info: 'ℹ️',
        key: '🔐',
        file: '📁',
        encrypt: '🔒',
        decrypt: '🔓',
        send: '📤',
        receive: '📥',
        progress: '🔄',
        complete: '✓',
        pending: '○',
        active: '●'
    },

    // Box Drawing
    boxes: {
        simple: {
            topLeft: '┌',
            topRight: '┐',
            bottomLeft: '└',
            bottomRight: '┘',
            horizontal: '─',
            vertical: '│'
        },
        double: {
            topLeft: '╔',
            topRight: '╗',
            bottomLeft: '╚',
            bottomRight: '╝',
            horizontal: '═',
            vertical: '║'
        }
    },

    // Animation
    animation: {
        enabled: true,
        spinnerFrames: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'],
        interval: 80
    },

    // Proof Certificate
    certificate: {
        width: 60,
        showTimestamp: true,
        showHashes: true,
        showSignature: true
    }
};

export default visualConfig;
