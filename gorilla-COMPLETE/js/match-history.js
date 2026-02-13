(function () {
    function applyMatchHistoryMixin(app) {
        if (!app) return;

        // Match History Tab Rendering
        app.renderMatchHistory = function () {
            const shows = this.getHistoryCollection('shows') || [];
            const container = document.getElementById('historyTimeline');
            
            if (!container) return;
            
            if (shows.length === 0) {
                container.innerHTML = `
                    <div class="empty-state">
                        <p>No shows booked yet</p>
                        <p class="empty-state-hint">Generate shows to see match history here</p>
                    </div>
                `;
                return;
            }

            // Group by week
            const byWeek = {};
            shows.forEach(show => {
                const week = show.weekNumber || 1;
                if (!byWeek[week]) byWeek[week] = [];
                byWeek[week].push(show);
            });

            // Render timeline
            let html = '<div class="history-timeline-container">';
            
            Object.keys(byWeek).sort((a, b) => b - a).forEach(week => {
                html += `
                    <div class="history-week">
                        <div class="history-week-header">
                            <h3>Week ${week}</h3>
                            <span class="history-week-shows">${byWeek[week].length} shows</span>
                        </div>
                `;
                
                byWeek[week].forEach(show => {
                    const completedSegments = show.segments.filter(s => s.completed).length;
                    const totalSegments = show.segments.length;
                    const completionPercent = totalSegments > 0 ? Math.round((completedSegments / totalSegments) * 100) : 0;
                    
                    html += `
                        <div class="history-show">
                            <div class="history-show-header">
                                <h4><span class="brand-badge brand-${show.brand.toLowerCase()}">${show.brand}</span></h4>
                                <span class="history-show-date">${new Date(show.date).toLocaleDateString()}</span>
                            </div>
                            <div class="history-completion-bar">
                                <div class="history-completion-fill" style="width: ${completionPercent}%"></div>
                                <span class="history-completion-text">${completedSegments}/${totalSegments} completed</span>
                            </div>
                            <div class="history-segments">
                    `;
                    
                    show.segments.forEach((seg, idx) => {
                        const icon = seg.completed ? '✓' : '○';
                        const statusClass = seg.completed ? 'completed' : 'pending';
                        const matchType = seg.matchType ? `(${seg.matchType})` : '';
                        
                        html += `
                            <div class="history-segment ${statusClass}">
                                <span class="history-segment-icon">${icon}</span>
                                <span class="history-segment-number">${idx + 1}.</span>
                                <span class="history-segment-participants">${seg.participants}</span>
                                <span class="history-segment-type">${matchType}</span>
                                ${seg.rivalryAction ? `<span class="history-segment-rivalry">${seg.rivalryAction}</span>` : ''}
                            </div>
                        `;
                    });
                    
                    html += `
                            </div>
                        </div>
                    `;
                });
                
                html += `</div>`;
            });
            
            html += '</div>';
            container.innerHTML = html;
        };

        // Search match history
        app.searchMatchHistory = function (query) {
            const shows = this.getHistoryCollection('shows') || [];
            const results = [];
            
            shows.forEach(show => {
                show.segments.forEach(seg => {
                    if (seg.participants.toLowerCase().includes(query.toLowerCase())) {
                        results.push({
                            show: show,
                            segment: seg,
                            week: show.weekNumber,
                            brand: show.brand,
                            date: show.date
                        });
                    }
                });
            });
            
            return results;
        };

        // Get wrestler's match history
        app.getWrestlerMatchHistory = function (wrestlerName) {
            const shows = this.getHistoryCollection('shows') || [];
            const matches = [];
            
            shows.forEach(show => {
                show.segments.forEach(seg => {
                    if (seg.type === 'match' && seg.participants.includes(wrestlerName)) {
                        matches.push({
                            week: show.weekNumber,
                            brand: show.brand,
                            date: show.date,
                            participants: seg.participants,
                            matchType: seg.matchType,
                            completed: seg.completed,
                            rivalryAction: seg.rivalryAction
                        });
                    }
                });
            });
            
            return matches.sort((a, b) => b.week - a.week);
        };

        // Get head-to-head record
        app.getHeadToHeadRecord = function (wrestler1, wrestler2) {
            const shows = this.getHistoryCollection('shows') || [];
            const matches = [];
            
            shows.forEach(show => {
                show.segments.forEach(seg => {
                    if (seg.type === 'match' && 
                        seg.participants.includes(wrestler1) && 
                        seg.participants.includes(wrestler2)) {
                        matches.push({
                            week: show.weekNumber,
                            brand: show.brand,
                            date: show.date,
                            participants: seg.participants,
                            matchType: seg.matchType
                        });
                    }
                });
            });
            
            return matches;
        };
    }

    window.applyMatchHistoryMixin = applyMatchHistoryMixin;
})();
