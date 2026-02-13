(function () {
    function applyUtilsMixin(app) {
        if (!app) return;
        
        // HTML escaping to prevent XSS
        app.escapeHTML = function (str) {
            if (typeof str !== 'string') return str;
            const map = {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;',
                '/': '&#x2F;',
                '`': '&#96;'
            };
            return str.replace(/[&<>"'/`]/g, m => map[m]);
        };
        
        // Validate wrestler name
        app.validateWrestlerName = function (name) {
            if (!name || typeof name !== 'string') return false;
            if (name.length === 0 || name.length > 50) return false;
            // Allow letters, numbers, spaces, apostrophes, hyphens
            const validPattern = /^[a-zA-Z0-9\s'\-\.]+$/;
            return validPattern.test(name);
        };
        
        // Sanitize user input
        app.sanitizeInput = function (input, type = 'text') {
            if (typeof input !== 'string') return input;
            
            // Trim whitespace
            input = input.trim();
            
            // Remove any script tags
            input = input.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
            
            // Based on type
            switch (type) {
                case 'name':
                    // Only allow safe characters
                    return input.replace(/[^a-zA-Z0-9\s'\-\.]/g, '');
                case 'number':
                    const num = parseInt(input);
                    return isNaN(num) ? 0 : num;
                case 'text':
                default:
                    return this.escapeHTML(input);
            }
        };
        
        // Debounce function for performance
        app.debounce = function (func, wait) {
            let timeout;
            return function executedFunction(...args) {
                const later = () => {
                    clearTimeout(timeout);
                    func(...args);
                };
                clearTimeout(timeout);
                timeout = setTimeout(later, wait);
            };
        };
        
        // Rate limiting for API calls
        app.rateLimit = function (func, limit, interval) {
            let calls = 0;
            let resetTime = Date.now() + interval;
            
            return function (...args) {
                if (Date.now() > resetTime) {
                    calls = 0;
                    resetTime = Date.now() + interval;
                }
                
                if (calls < limit) {
                    calls++;
                    return func.apply(this, args);
                } else {
                    throw new Error('Rate limit exceeded. Please wait a moment.');
                }
            };
        };
    }
    
    window.applyUtilsMixin = applyUtilsMixin;
})();
