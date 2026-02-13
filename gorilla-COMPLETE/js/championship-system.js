(function () {
    function applyChampionshipSystemMixin(app) {
        if (!app) return;

        // Track title change
        app.recordTitleChange = function (championship, previousChampion, newChampion, matchType, week, ppv = null) {
            const championships = this.getChampionships();
            const title = championships.find(c => c.name === championship);
            
            if (!title) return false;

            // End previous reign
            if (title.currentReign) {
                title.currentReign.endWeek = week;
                title.currentReign.daysHeld = (week - title.currentReign.startWeek) * 7;
                title.currentReign.endedAt = ppv || 'Weekly Show';
            }

            // Add to history
            title.reignHistory = title.reignHistory || [];
            if (title.currentReign) {
                title.reignHistory.push({...title.currentReign});
            }

            // Start new reign
            title.currentChampion = newChampion;
            title.currentReign = {
                champion: newChampion,
                startWeek: week,
                startDate: new Date().toISOString().split('T')[0],
                wonFrom: previousChampion,
                wonAt: ppv || 'Weekly Show',
                matchType: matchType,
                defenses: 0,
                successfulDefenses: 0,
                daysHeld: 0
            };

            // Update wrestler's title count
            const roster = this.getRoster(title.brand);
            const wrestler = roster.find(w => w.name === newChampion);
            if (wrestler) {
                wrestler.titleReigns = (wrestler.titleReigns || 0) + 1;
                wrestler.currentTitleReigns = wrestler.currentTitleReigns || [];
                wrestler.currentTitleReigns.push(championship);
                this.saveRoster(title.brand, roster);
            }

            this.saveChampionships(championships);
            this.showToast(`NEW CHAMPION: ${newChampion} wins ${championship}!`, 'success');
            
            return true;
        };

        // Record title defense
        app.recordTitleDefense = function (championship, result, challenger, matchType, week, ppv = null) {
            const championships = this.getChampionships();
            const title = championships.find(c => c.name === championship);
            
            if (!title || !title.currentReign) return false;

            title.currentReign.defenses++;
            
            if (result === 'retained') {
                title.currentReign.successfulDefenses++;
                title.currentReign.lastDefenseWeek = week;
                title.currentReign.lastDefenseAgainst = challenger;
                
                // Add to defense history
                title.currentReign.defenseHistory = title.currentReign.defenseHistory || [];
                title.currentReign.defenseHistory.push({
                    week: week,
                    challenger: challenger,
                    matchType: matchType,
                    result: 'retained',
                    location: ppv || 'Weekly Show'
                });
            } else {
                // Title changed hands
                this.recordTitleChange(championship, title.currentChampion, challenger, matchType, week, ppv);
                return true;
            }

            this.saveChampionships(championships);
            return true;
        };

        // Get longest reign
        app.getLongestReign = function (championship) {
            const championships = this.getChampionships();
            const title = championships.find(c => c.name === championship);
            
            if (!title || !title.reignHistory || title.reignHistory.length === 0) {
                return null;
            }

            return title.reignHistory.reduce((longest, reign) => {
                const daysHeld = reign.daysHeld || 0;
                return daysHeld > (longest.daysHeld || 0) ? reign : longest;
            });
        };

        // Get most defenses in single reign
        app.getMostDefensesReign = function (championship) {
            const championships = this.getChampionships();
            const title = championships.find(c => c.name === championship);
            
            if (!title || !title.reignHistory || title.reignHistory.length === 0) {
                return null;
            }

            return title.reignHistory.reduce((most, reign) => {
                const defenses = reign.successfulDefenses || 0;
                return defenses > (most.successfulDefenses || 0) ? reign : most;
            });
        };

        // #1 Contender Ranking System
        app.calculateNumberOneContender = function (championship) {
            const championships = this.getChampionships();
            const title = championships.find(c => c.name === championship);
            
            if (!title) return null;

            const roster = this.getRoster(title.brand);
            const champion = title.currentChampion;
            
            // Filter eligible contenders
            const contenders = roster.filter(w => {
                // Not the champion
                if (w.name === champion) return false;
                
                // Not injured
                if (w.injured) return false;
                
                // Must be same division or adjacent
                const titleDivision = title.division || 'main-event';
                if (w.division !== titleDivision) {
                    // Allow midcard to challenge main event titles
                    if (!(titleDivision === 'main-event' && w.division === 'midcard')) {
                        return false;
                    }
                }
                
                return true;
            });

            // Score each contender
            const scored = contenders.map(w => {
                let score = w.powerRanking || 50;
                
                // Recent wins bonus
                const recentWins = (w.wins || 0) - (w.previousWins || 0);
                score += recentWins * 10;
                
                // Momentum bonus
                if (w.momentum === 'rising' || w.momentum_state === 'rising') {
                    score += 15;
                }
                
                // Win streak bonus
                const winStreak = this.calculateWinStreak(w);
                score += winStreak * 5;
                
                // Penalty if recently challenged
                const lastChallenged = w.lastTitleChallengeWeek || 0;
                const weeksSinceChallenge = (this.currentSeasonWeek || 1) - lastChallenged;
                if (weeksSinceChallenge < 8) {
                    score -= 20; // Penalize recent challengers
                }
                
                // Penalty if they lost to champion recently
                const headToHead = this.getHeadToHeadRecord(w.name, champion);
                if (headToHead && headToHead.length > 0) {
                    const recentMatch = headToHead[0];
                    // If they lost recently, penalize
                    score -= 10;
                }
                
                return {
                    ...w,
                    contenderScore: score
                };
            });

            // Sort by score
            scored.sort((a, b) => b.contenderScore - a.contenderScore);
            
            return scored.slice(0, 3); // Top 3 contenders
        };

        // Calculate win streak
        app.calculateWinStreak = function (wrestler) {
            // This is a simplified version - in reality you'd track match results
            const wins = wrestler.wins || 0;
            const losses = wrestler.losses || 0;
            const recentWins = wins - (wrestler.previousWins || 0);
            const recentLosses = losses - (wrestler.previousLosses || 0);
            
            if (recentLosses > 0) return 0;
            return recentWins;
        };

        // Auto-assign #1 contender
        app.assignNumberOneContender = function (championship) {
            const contenders = this.calculateNumberOneContender(championship);
            
            if (!contenders || contenders.length === 0) {
                this.showToast('No eligible contenders found', 'warning');
                return null;
            }

            const topContender = contenders[0];
            
            // Mark as #1 contender
            const roster = this.getRoster(this.currentBrand);
            const wrestler = roster.find(w => w.name === topContender.name);
            if (wrestler) {
                wrestler.numberOneContenderFor = championship;
                wrestler.lastTitleChallengeWeek = this.currentSeasonWeek || 1;
                this.saveRoster(this.currentBrand, roster);
            }

            this.showToast(`#1 Contender: ${topContender.name} (Score: ${Math.round(topContender.contenderScore)})`, 'success');
            
            return topContender;
        };

        // Render title reign stats
        app.renderTitleReignStats = function (championship) {
            const championships = this.getChampionships();
            const title = championships.find(c => c.name === championship);
            
            if (!title) return '<p>Championship not found</p>';

            const currentWeek = this.currentSeasonWeek || 1;
            const daysHeld = title.currentReign ? (currentWeek - title.currentReign.startWeek) * 7 : 0;
            const defenses = title.currentReign ? title.currentReign.successfulDefenses : 0;
            
            const longest = this.getLongestReign(championship);
            const mostDefenses = this.getMostDefensesReign(championship);
            
            let html = `
                <div class="title-reign-stats">
                    <h3>${championship}</h3>
                    
                    ${title.currentReign ? `
                        <div class="current-reign">
                            <h4>Current Reign</h4>
                            <div class="stat-row">
                                <span class="stat-label">Champion:</span>
                                <span class="stat-value">${title.currentReign.champion}</span>
                            </div>
                            <div class="stat-row">
                                <span class="stat-label">Days Held:</span>
                                <span class="stat-value">${daysHeld} days</span>
                            </div>
                            <div class="stat-row">
                                <span class="stat-label">Defenses:</span>
                                <span class="stat-value">${defenses}</span>
                            </div>
                            <div class="stat-row">
                                <span class="stat-label">Won From:</span>
                                <span class="stat-value">${title.currentReign.wonFrom} at ${title.currentReign.wonAt}</span>
                            </div>
                        </div>
                    ` : '<p>Title currently vacant</p>'}
                    
                    ${longest ? `
                        <div class="title-records">
                            <h4>Records</h4>
                            <div class="stat-row">
                                <span class="stat-label">Longest Reign:</span>
                                <span class="stat-value">${longest.champion} (${longest.daysHeld} days)</span>
                            </div>
                            ${mostDefenses ? `
                                <div class="stat-row">
                                    <span class="stat-label">Most Defenses:</span>
                                    <span class="stat-value">${mostDefenses.champion} (${mostDefenses.successfulDefenses})</span>
                                </div>
                            ` : ''}
                        </div>
                    ` : ''}
                </div>
            `;
            
            return html;
        };

        // Render #1 contenders
        app.renderNumberOneContenders = function (championship) {
            const contenders = this.calculateNumberOneContender(championship);
            
            if (!contenders || contenders.length === 0) {
                return '<p>No eligible contenders</p>';
            }

            let html = '<div class="contenders-list"><h4>Top Contenders</h4>';
            
            contenders.forEach((c, idx) => {
                html += `
                    <div class="contender-card">
                        <div class="contender-rank">#${idx + 1}</div>
                        <div class="contender-info">
                            <h5>${c.name}</h5>
                            <div class="contender-stats">
                                <span>Record: ${c.wins || 0}-${c.losses || 0}</span>
                                <span>Ranking: ${Math.round(c.powerRanking || 0)}</span>
                                <span>Score: ${Math.round(c.contenderScore)}</span>
                            </div>
                        </div>
                        ${idx === 0 ? `
                            <button onclick="app.assignNumberOneContender('${championship}')">Make #1 Contender</button>
                        ` : ''}
                    </div>
                `;
            });
            
            html += '</div>';
            return html;
        };
    }

    window.applyChampionshipSystemMixin = applyChampionshipSystemMixin;
})();
