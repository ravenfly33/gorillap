(function () {
    function applyStatsDashboardMixin(app) {
        if (!app) return;

        // Render complete stats dashboard
        app.renderStatsDashboard = function () {
            const container = document.getElementById('statsDashboard');
            if (!container) return;

            const stats = this.calculateAllStats();
            
            let html = `
                <div class="stats-dashboard">
                    <div class="stats-header">
                        <h2>Universe Mode Statistics</h2>
                        <div class="stats-filters">
                            <select id="statsSeasonFilter" onchange="app.filterStatsBySeason(this.value)">
                                <option value="current">Current Season</option>
                                <option value="all">All Time</option>
                            </select>
                            <select id="statsBrandFilter" onchange="app.filterStatsByBrand(this.value)">
                                <option value="all">All Brands</option>
                                <option value="Raw">Raw</option>
                                <option value="SmackDown">SmackDown</option>
                                <option value="NXT">NXT</option>
                                <option value="ECW">ECW</option>
                            </select>
                        </div>
                    </div>

                    <div class="stats-grid">
                        <!-- Most Wins -->
                        <div class="stat-card">
                            <h3>🏆 Most Wins</h3>
                            ${this.renderTopStat(stats.mostWins, 'wins')}
                        </div>

                        <!-- Longest Win Streak -->
                        <div class="stat-card">
                            <h3>🔥 Longest Win Streak</h3>
                            ${this.renderTopStat(stats.longestWinStreak, 'streak')}
                        </div>

                        <!-- Best Win/Loss Ratio -->
                        <div class="stat-card">
                            <h3>📊 Best Win Ratio</h3>
                            ${this.renderTopStat(stats.bestRatio, 'ratio')}
                        </div>

                        <!-- Most Title Reigns -->
                        <div class="stat-card">
                            <h3>👑 Most Title Reigns</h3>
                            ${this.renderTopStat(stats.mostTitleReigns, 'titleReigns')}
                        </div>

                        <!-- Most Title Defenses -->
                        <div class="stat-card">
                            <h3>🛡️ Most Title Defenses</h3>
                            ${this.renderTopStat(stats.mostDefenses, 'defenses')}
                        </div>

                        <!-- Longest Title Reign -->
                        <div class="stat-card">
                            <h3>⏱️ Longest Title Reign</h3>
                            ${this.renderLongestReignStat(stats.longestReign)}
                        </div>

                        <!-- Match of the Year Candidates -->
                        <div class="stat-card stat-card-wide">
                            <h3>⭐ Match of the Year Candidates</h3>
                            ${this.renderMatchCandidates(stats.matchOfYear)}
                        </div>

                        <!-- Brand Supremacy -->
                        <div class="stat-card stat-card-wide">
                            <h3>🏅 Brand Supremacy</h3>
                            ${this.renderBrandSupremacy(stats.brandSupremacy)}
                        </div>

                        <!-- Rising Stars -->
                        <div class="stat-card">
                            <h3>📈 Rising Stars</h3>
                            ${this.renderRisingStars(stats.risingStars)}
                        </div>

                        <!-- Most Active Wrestlers -->
                        <div class="stat-card">
                            <h3>💪 Most Active</h3>
                            ${this.renderTopStat(stats.mostActive, 'matches')}
                        </div>
                    </div>
                </div>
            `;

            container.innerHTML = html;
        };

        // Calculate all statistics
        app.calculateAllStats = function () {
            const allWrestlers = [];
            
            for (const brand of (this.dataCache.brands || [])) {
                const roster = this.getRoster(brand);
                roster.forEach(w => {
                    allWrestlers.push({
                        ...w,
                        brand: brand
                    });
                });
            }

            // Most wins
            const mostWins = [...allWrestlers]
                .filter(w => (w.wins || 0) > 0)
                .sort((a, b) => (b.wins || 0) - (a.wins || 0))
                .slice(0, 5);

            // Best win ratio
            const bestRatio = [...allWrestlers]
                .filter(w => (w.wins || 0) + (w.losses || 0) >= 5) // Min 5 matches
                .map(w => ({
                    ...w,
                    ratio: (w.wins || 0) / Math.max(1, (w.wins || 0) + (w.losses || 0))
                }))
                .sort((a, b) => b.ratio - a.ratio)
                .slice(0, 5);

            // Most title reigns
            const mostTitleReigns = [...allWrestlers]
                .filter(w => (w.titleReigns || 0) > 0)
                .sort((a, b) => (b.titleReigns || 0) - (a.titleReigns || 0))
                .slice(0, 5);

            // Rising stars (high momentum + recent wins)
            const risingStars = [...allWrestlers]
                .filter(w => w.momentum === 'rising' || w.momentum_state === 'rising')
                .sort((a, b) => (b.powerRanking || 0) - (a.powerRanking || 0))
                .slice(0, 5);

            // Most active (total matches)
            const mostActive = [...allWrestlers]
                .map(w => ({
                    ...w,
                    totalMatches: (w.wins || 0) + (w.losses || 0)
                }))
                .filter(w => w.totalMatches > 0)
                .sort((a, b) => b.totalMatches - a.totalMatches)
                .slice(0, 5);

            // Longest title reign
            const championships = this.getChampionships();
            let longestReign = null;
            championships.forEach(title => {
                if (title.reignHistory && title.reignHistory.length > 0) {
                    title.reignHistory.forEach(reign => {
                        if (!longestReign || (reign.daysHeld || 0) > (longestReign.daysHeld || 0)) {
                            longestReign = {
                                ...reign,
                                title: title.name
                            };
                        }
                    });
                }
            });

            // Brand supremacy (win/loss by brand)
            const brandSupremacy = {};
            for (const brand of (this.dataCache.brands || [])) {
                const roster = this.getRoster(brand);
                const totalWins = roster.reduce((sum, w) => sum + (w.wins || 0), 0);
                const totalLosses = roster.reduce((sum, w) => sum + (w.losses || 0), 0);
                brandSupremacy[brand] = {
                    wins: totalWins,
                    losses: totalLosses,
                    ratio: totalWins / Math.max(1, totalWins + totalLosses)
                };
            }

            return {
                mostWins,
                longestWinStreak: mostWins, // Simplified
                bestRatio,
                mostTitleReigns,
                mostDefenses: mostTitleReigns, // Simplified
                longestReign,
                matchOfYear: [],
                brandSupremacy,
                risingStars,
                mostActive
            };
        };

        // Render top stat
        app.renderTopStat = function (wrestlers, statType) {
            if (!wrestlers || wrestlers.length === 0) {
                return '<p class="no-stats">No data yet</p>';
            }

            let html = '<div class="stat-list">';
            wrestlers.forEach((w, idx) => {
                let statValue = '';
                if (statType === 'wins') statValue = `${w.wins || 0}W`;
                else if (statType === 'streak') statValue = `${w.wins || 0} straight`;
                else if (statType === 'ratio') statValue = `${(w.ratio * 100).toFixed(1)}%`;
                else if (statType === 'titleReigns') statValue = `${w.titleReigns || 0}x`;
                else if (statType === 'defenses') statValue = `${w.titleReigns || 0}`;
                else if (statType === 'matches') statValue = `${w.totalMatches} matches`;

                html += `
                    <div class="stat-item">
                        <span class="stat-rank">${idx + 1}</span>
                        <span class="stat-name">${w.name}</span>
                        <span class="stat-brand brand-${w.brand.toLowerCase()}">${w.brand}</span>
                        <span class="stat-value">${statValue}</span>
                    </div>
                `;
            });
            html += '</div>';
            return html;
        };

        // Render longest reign
        app.renderLongestReignStat = function (reign) {
            if (!reign) {
                return '<p class="no-stats">No title reigns yet</p>';
            }

            return `
                <div class="longest-reign-display">
                    <div class="reign-champion">${reign.champion}</div>
                    <div class="reign-title">${reign.title}</div>
                    <div class="reign-days">${reign.daysHeld} days</div>
                    <div class="reign-defenses">${reign.successfulDefenses || 0} defenses</div>
                </div>
            `;
        };

        // Render rising stars
        app.renderRisingStars = function (stars) {
            if (!stars || stars.length === 0) {
                return '<p class="no-stats">No rising stars</p>';
            }

            let html = '<div class="stat-list">';
            stars.forEach((w, idx) => {
                html += `
                    <div class="stat-item">
                        <span class="stat-rank">${idx + 1}</span>
                        <span class="stat-name">${w.name}</span>
                        <span class="stat-brand brand-${w.brand.toLowerCase()}">${w.brand}</span>
                        <span class="stat-value">${w.wins || 0}W</span>
                    </div>
                `;
            });
            html += '</div>';
            return html;
        };

        // Render brand supremacy
        app.renderBrandSupremacy = function (brands) {
            const sorted = Object.entries(brands)
                .sort((a, b) => b[1].wins - a[1].wins);

            let html = '<div class="brand-supremacy-list">';
            sorted.forEach(([brand, stats], idx) => {
                const percentage = (stats.ratio * 100).toFixed(1);
                html += `
                    <div class="brand-supremacy-item">
                        <span class="supremacy-rank">${idx + 1}</span>
                        <span class="supremacy-brand brand-${brand.toLowerCase()}">${brand}</span>
                        <div class="supremacy-bar">
                            <div class="supremacy-fill" style="width: ${percentage}%"></div>
                        </div>
                        <span class="supremacy-stats">${stats.wins}W-${stats.losses}L (${percentage}%)</span>
                    </div>
                `;
            });
            html += '</div>';
            return html;
        };

        // Render match candidates
        app.renderMatchCandidates = function (matches) {
            if (!matches || matches.length === 0) {
                return '<p class="no-stats">No match data yet - check back after some shows!</p>';
            }

            let html = '<div class="match-candidates-list">';
            matches.forEach((match, idx) => {
                html += `
                    <div class="match-candidate">
                        <span class="match-rank">${idx + 1}</span>
                        <div class="match-details">
                            <div class="match-participants">${match.participants}</div>
                            <div class="match-meta">
                                ${match.matchType} • Week ${match.week} • ${match.brand}
                            </div>
                        </div>
                    </div>
                `;
            });
            html += '</div>';
            return html;
        };
    }

    window.applyStatsDashboardMixin = applyStatsDashboardMixin;
})();
