(function () {
    function applyInjurySystemMixin(app) {
        if (!app) return;

        // Injury severity levels
        app.injurySeverities = {
            MINOR: { name: 'Minor', weeks: 2, color: '#fbbf24' },
            MODERATE: { name: 'Moderate', weeks: 4, color: '#f97316' },
            MAJOR: { name: 'Major', weeks: 8, color: '#dc2626' },
            CAREER_THREATENING: { name: 'Career Threatening', weeks: 16, color: '#7f1d1d' }
        };

        // Injure a wrestler
        app.injureWrestler = function (wrestlerName, severity = 'MODERATE', customWeeks = null) {
            const roster = this.getRoster(this.currentBrand);
            const wrestler = roster.find(w => w.name === wrestlerName);
            
            if (!wrestler) {
                console.warn(`Wrestler ${wrestlerName} not found`);
                return false;
            }

            const severityData = this.injurySeverities[severity] || this.injurySeverities.MODERATE;
            const weeksOut = customWeeks || severityData.weeks;
            
            wrestler.injured = true;
            wrestler.injurySeverity = severity;
            wrestler.injuryWeeksRemaining = weeksOut;
            wrestler.injuryWeekOccurred = this.currentSeasonWeek || 1;
            wrestler.injuryReturnWeek = (this.currentSeasonWeek || 1) + weeksOut;
            wrestler.injuryHistory = wrestler.injuryHistory || [];
            wrestler.injuryHistory.push({
                severity: severity,
                weeks: weeksOut,
                weekOccurred: this.currentSeasonWeek || 1,
                returnWeek: (this.currentSeasonWeek || 1) + weeksOut
            });

            this.saveRoster(this.currentBrand, roster);
            this.showToast(`${wrestlerName} injured (${severityData.name} - ${weeksOut} weeks)`, 'warning');
            
            return true;
        };

        // Clear injury (wrestler returns)
        app.clearInjury = function (wrestlerName, returnAngle = null) {
            const roster = this.getRoster(this.currentBrand);
            const wrestler = roster.find(w => w.name === wrestlerName);
            
            if (!wrestler) return false;

            wrestler.injured = false;
            wrestler.injurySeverity = null;
            wrestler.injuryWeeksRemaining = 0;
            wrestler.clearedToReturn = true;
            wrestler.returnAngle = returnAngle; // 'surprise', 'announced', 'attack', etc.

            this.saveRoster(this.currentBrand, roster);
            this.showToast(`${wrestlerName} cleared to return!`, 'success');
            
            return true;
        };

        // Update injuries on week advance
        app.updateInjuriesOnWeekAdvance = function () {
            for (const brand of (this.dataCache.brands || [])) {
                const roster = this.getRoster(brand);
                let returningWrestlers = [];

                roster.forEach(wrestler => {
                    if (wrestler.injured && wrestler.injuryWeeksRemaining > 0) {
                        wrestler.injuryWeeksRemaining--;
                        
                        if (wrestler.injuryWeeksRemaining === 0) {
                            // Auto-clear injury
                            wrestler.injured = false;
                            wrestler.clearedToReturn = true;
                            returningWrestlers.push(wrestler.name);
                        }
                    }
                });

                if (returningWrestlers.length > 0) {
                    this.saveRoster(brand, roster);
                    this.showToast(`${brand}: ${returningWrestlers.join(', ')} cleared to return!`, 'success');
                }
            }
        };

        // Get all injured wrestlers
        app.getInjuredWrestlers = function (brand = null) {
            const brands = brand ? [brand] : (this.dataCache.brands || []);
            const injured = [];

            brands.forEach(b => {
                const roster = this.getRoster(b);
                roster.forEach(w => {
                    if (w.injured) {
                        injured.push({
                            ...w,
                            brand: b
                        });
                    }
                });
            });

            return injured.sort((a, b) => a.injuryWeeksRemaining - b.injuryWeeksRemaining);
        };

        // Render injury report
        app.renderInjuryReport = function () {
            const container = document.getElementById('injuryReportContainer');
            if (!container) return;

            const injured = this.getInjuredWrestlers();

            if (injured.length === 0) {
                container.innerHTML = `
                    <div class="empty-state">
                        <p>No wrestlers currently injured</p>
                    </div>
                `;
                return;
            }

            let html = '<div class="injury-report-list">';
            
            injured.forEach(wrestler => {
                const severity = this.injurySeverities[wrestler.injurySeverity] || this.injurySeverities.MODERATE;
                const weekText = wrestler.injuryWeeksRemaining === 1 ? 'week' : 'weeks';
                
                html += `
                    <div class="injury-report-card">
                        <div class="injury-report-header">
                            <h4>${wrestler.name}</h4>
                            <span class="brand-badge brand-${wrestler.brand.toLowerCase()}">${wrestler.brand}</span>
                        </div>
                        <div class="injury-report-details">
                            <div class="injury-severity" style="color: ${severity.color}">
                                ${severity.name} Injury
                            </div>
                            <div class="injury-timeline">
                                <span class="injury-weeks-out">${wrestler.injuryWeeksRemaining} ${weekText} remaining</span>
                                <span class="injury-return-week">Returns: Week ${wrestler.injuryReturnWeek}</span>
                            </div>
                        </div>
                        <div class="injury-actions">
                            <button class="btn-small" onclick="app.clearInjury('${wrestler.name}')">Clear Injury</button>
                            <button class="btn-small" onclick="app.planReturnAngle('${wrestler.name}')">Plan Return</button>
                        </div>
                    </div>
                `;
            });
            
            html += '</div>';
            container.innerHTML = html;
        };

        // Plan return angle
        app.planReturnAngle = function (wrestlerName) {
            const returnTypes = [
                'Surprise Return - Interrupt promo',
                'Announced Return - Build anticipation',
                'Return & Attack - Target rival',
                'Royal Rumble Return',
                'Save Partner - Run-in'
            ];

            const choice = prompt(`Plan return for ${wrestlerName}:\n\n` + 
                returnTypes.map((t, i) => `${i + 1}. ${t}`).join('\n') + 
                '\n\nEnter number (1-5):');

            if (choice && choice >= 1 && choice <= 5) {
                const returnAngle = returnTypes[choice - 1];
                
                const roster = this.getRoster(this.currentBrand);
                const wrestler = roster.find(w => w.name === wrestlerName);
                if (wrestler) {
                    wrestler.returnAngle = returnAngle;
                    this.saveRoster(this.currentBrand, roster);
                    this.showToast(`Return planned: ${returnAngle}`, 'success');
                }
            }
        };

        // Injury risk by match type
        app.getInjuryRiskByMatchType = function (matchType) {
            const riskLevels = {
                'Singles': 5,
                'Tag Team': 8,
                'Triple Threat': 12,
                'Fatal 4-Way': 15,
                'Steel Cage': 20,
                'Ladder': 30,
                'Tables': 25,
                'TLC': 40,
                'Hell in a Cell': 35,
                'Elimination Chamber': 30,
                'Last Man Standing': 28,
                'I Quit': 25,
                'No DQ': 22,
                'Falls Count Anywhere': 20,
                'Ironman': 18
            };

            return riskLevels[matchType] || 10; // Default 10% risk
        };

        // Simulate injury chance after match
        app.checkMatchInjury = function (wrestler, matchType) {
            const risk = this.getInjuryRiskByMatchType(matchType);
            const random = Math.random() * 100;

            if (random < risk) {
                // Injury occurred
                const severityRoll = Math.random() * 100;
                let severity = 'MINOR';
                
                if (severityRoll > 90) severity = 'MAJOR';
                else if (severityRoll > 70) severity = 'MODERATE';
                
                return { injured: true, severity: severity };
            }

            return { injured: false };
        };
    }

    window.applyInjurySystemMixin = applyInjurySystemMixin;
})();
