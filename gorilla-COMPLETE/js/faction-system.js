(function () {
    function applyFactionSystemMixin(app) {
        if (!app) return;

        // Faction loyalty tracking (0-100)
        app.updateFactionLoyalty = function (factionId, memberId, change) {
            const factions = this.getFactions();
            const faction = factions.find(f => f.id === factionId);
            
            if (!faction) return;

            faction.memberLoyalty = faction.memberLoyalty || {};
            faction.memberLoyalty[memberId] = Math.max(0, Math.min(100, 
                (faction.memberLoyalty[memberId] || 100) + change
            ));

            this.saveFactions(factions);
        };

        // Check for faction instability
        app.checkFactionStability = function (factionId) {
            const factions = this.getFactions();
            const faction = factions.find(f => f.id === factionId);
            
            if (!faction || !faction.memberLoyalty) return 100;

            const loyalties = Object.values(faction.memberLoyalty);
            const averageLoyalty = loyalties.reduce((a, b) => a + b, 0) / loyalties.length;

            return averageLoyalty;
        };

        // Faction breakup types
        app.factionBreakupTypes = {
            BETRAYAL: {
                name: 'Betrayal',
                description: 'One member turns on the faction',
                minWeeks: 4,
                generates: 'Intense 1v1 rivalry'
            },
            LEADERSHIP_CHALLENGE: {
                name: 'Leadership Challenge',
                description: 'Member challenges leader for control',
                minWeeks: 6,
                generates: 'Leader vs Challenger feud'
            },
            MUTUAL_SPLIT: {
                name: 'Mutual Split',
                description: 'Amicable separation, no feud',
                minWeeks: 2,
                generates: 'None'
            },
            IMPLOSION: {
                name: 'Implosion',
                description: 'Everyone turns on everyone',
                minWeeks: 8,
                generates: 'Multi-person rivalry'
            },
            EXILE: {
                name: 'Exile',
                description: 'Faction kicks out weak link',
                minWeeks: 3,
                generates: 'Underdog revenge story'
            }
        };

        // Initiate faction breakup
        app.initiateFactionBreakup = function (factionId, breakupType, turningSuperstar = null) {
            const factions = this.getFactions();
            const faction = factions.find(f => f.id === factionId);
            
            if (!faction) return false;

            const breakup = this.factionBreakupTypes[breakupType];
            if (!breakup) return false;

            faction.breakupInProgress = true;
            faction.breakupType = breakupType;
            faction.breakupWeek = this.currentSeasonWeek || 1;
            faction.breakupTurningSuperstar = turningSuperstar;
            faction.breakupWeeksRemaining = breakup.minWeeks;

            // Create storyline from breakup
            if (breakupType === 'BETRAYAL' && turningSuperstar) {
                const target = faction.leader !== turningSuperstar ? faction.leader : faction.members[0];
                
                this.createFactionBreakupStoryline(
                    turningSuperstar,
                    target,
                    faction.brand,
                    breakup.minWeeks
                );
            }

            this.saveFactions(factions);
            this.showToast(`${faction.name} breakup initiated: ${breakup.name}`, 'warning');
            
            return true;
        };

        // Create storyline from faction breakup
        app.createFactionBreakupStoryline = function (turningSuperstar, target, brand, weeks) {
            const storyline = {
                id: Date.now(),
                brand: brand,
                wrestlers: [turningSuperstar, target],
                intensity: 4, // High heat from betrayal
                currentWeek: 1,
                totalWeeks: weeks,
                active: true,
                notes: `FACTION BREAKUP: ${turningSuperstar} betrays ${target}`,
                origin: 'faction_breakup'
            };

            const storylines = this.getStorylines();
            storylines.push(storyline);
            this.saveStorylines(storylines);
        };

        // Update faction breakups on week advance
        app.updateFactionBreakupsOnWeekAdvance = function () {
            const factions = this.getFactions();
            let breakupsCompleted = [];

            factions.forEach(faction => {
                if (faction.breakupInProgress && faction.breakupWeeksRemaining > 0) {
                    faction.breakupWeeksRemaining--;

                    if (faction.breakupWeeksRemaining === 0) {
                        // Complete breakup
                        faction.active = false;
                        faction.breakupCompleted = true;
                        faction.breakupCompletedWeek = this.currentSeasonWeek || 1;
                        breakupsCompleted.push(faction.name);
                    }
                }
            });

            if (breakupsCompleted.length > 0) {
                this.saveFactions(factions);
                this.showToast(`Factions dissolved: ${breakupsCompleted.join(', ')}`, 'info');
            }
        };

        // Faction interference system
        app.generateFactionInterference = function (match) {
            // Check if either participant is in a faction
            const factions = this.getFactions().filter(f => f.active && f.brand === this.currentBrand);
            
            for (const faction of factions) {
                const allMembers = [faction.leader, ...(faction.members || [])];
                
                // Check if match involves faction member
                const involvedMember = allMembers.find(m => match.participants.includes(m));
                
                if (involvedMember) {
                    // 40% chance of interference
                    if (Math.random() < 0.4) {
                        const interferer = allMembers.find(m => m !== involvedMember) || faction.leader;
                        
                        return {
                            occurs: true,
                            type: 'distraction', // or 'attack', 'save'
                            interferer: interferer,
                            faction: faction.name
                        };
                    }
                }
            }

            return { occurs: false };
        };

        // Suggest faction warfare matches
        app.suggestFactionWarfareMatches = function (faction1Id, faction2Id) {
            const factions = this.getFactions();
            const f1 = factions.find(f => f.id === faction1Id);
            const f2 = factions.find(f => f.id === faction2Id);

            if (!f1 || !f2) return [];

            const suggestions = [];

            // Week 1: Leaders promo
            suggestions.push({
                week: 1,
                type: 'promo',
                participants: `${f1.leader} & ${f2.leader}`,
                description: 'Leaders exchange words'
            });

            // Week 2: Tag team match
            const f1Members = f1.members && f1.members.length >= 1 ? f1.members : [f1.leader];
            const f2Members = f2.members && f2.members.length >= 1 ? f2.members : [f2.leader];
            
            suggestions.push({
                week: 2,
                type: 'match',
                matchType: 'Tag Team',
                participants: `${f1Members[0]} & ${f1Members[1] || f1.leader} vs ${f2Members[0]} & ${f2Members[1] || f2.leader}`,
                description: 'Tag team confrontation'
            });

            // Week 3: Numbers beatdown
            suggestions.push({
                week: 3,
                type: 'angle',
                participants: `${f1.name} vs ${f2.name}`,
                description: 'Post-match beatdown'
            });

            // Week 4: 6-man tag (if possible)
            if (f1Members.length >= 2 && f2Members.length >= 2) {
                suggestions.push({
                    week: 4,
                    type: 'match',
                    matchType: '6-Man Tag',
                    participants: `${f1.leader} & ${f1Members[0]} & ${f1Members[1]} vs ${f2.leader} & ${f2Members[0]} & ${f2Members[1]}`,
                    description: '6-man tag warfare'
                });
            }

            // Week 5: Leader vs Leader
            suggestions.push({
                week: 5,
                type: 'match',
                matchType: 'Singles',
                participants: `${f1.leader} vs ${f2.leader}`,
                description: 'Leaders settle it'
            });

            // Week 6-8: Build to WarGames/Survivor Series
            suggestions.push({
                week: 8,
                type: 'match',
                matchType: 'WarGames',
                participants: `${f1.name} vs ${f2.name}`,
                description: 'WarGames blow-off'
            });

            return suggestions;
        };

        // Render faction breakup manager
        app.renderFactionBreakupManager = function () {
            const container = document.getElementById('factionBreakupContainer');
            if (!container) return;

            const factions = this.getFactions().filter(f => f.active);

            if (factions.length === 0) {
                container.innerHTML = '<div class="empty-state"><p>No active factions</p></div>';
                return;
            }

            let html = '<div class="faction-breakup-list">';

            factions.forEach(faction => {
                const stability = this.checkFactionStability(faction.id);
                const stabilityClass = stability < 30 ? 'unstable' : stability < 60 ? 'shaky' : 'stable';
                const allMembers = [faction.leader, ...(faction.members || [])];

                html += `
                    <div class="faction-card">
                        <div class="faction-header">
                            <h4>${faction.name}</h4>
                            <span class="brand-badge brand-${faction.brand.toLowerCase()}">${faction.brand}</span>
                        </div>
                        <div class="faction-members">
                            <strong>Leader:</strong> ${faction.leader}<br>
                            <strong>Members:</strong> ${(faction.members || []).join(', ') || 'None'}
                        </div>
                        <div class="faction-stability ${stabilityClass}">
                            Stability: ${Math.round(stability)}%
                        </div>
                        ${faction.breakupInProgress ? `
                            <div class="faction-breakup-progress">
                                <strong>Breakup in Progress:</strong> ${faction.breakupType}<br>
                                <strong>Weeks Remaining:</strong> ${faction.breakupWeeksRemaining}
                            </div>
                        ` : `
                            <div class="faction-actions">
                                <select id="breakupType${faction.id}">
                                    <option value="">Select Breakup Type...</option>
                                    ${Object.keys(this.factionBreakupTypes).map(type => 
                                        `<option value="${type}">${this.factionBreakupTypes[type].name}</option>`
                                    ).join('')}
                                </select>
                                <select id="turningSuperstar${faction.id}">
                                    <option value="">Select Turning Superstar...</option>
                                    ${allMembers.map(m => `<option value="${m}">${m}</option>`).join('')}
                                </select>
                                <button onclick="app.confirmFactionBreakup(${faction.id})">Initiate Breakup</button>
                            </div>
                        `}
                    </div>
                `;
            });

            html += '</div>';
            container.innerHTML = html;
        };

        // Confirm faction breakup
        app.confirmFactionBreakup = function (factionId) {
            const breakupType = document.getElementById(`breakupType${factionId}`)?.value;
            const turningSuperstar = document.getElementById(`turningSuperstar${factionId}`)?.value;

            if (!breakupType) {
                this.showToast('Select a breakup type', 'error');
                return;
            }

            if ((breakupType === 'BETRAYAL' || breakupType === 'LEADERSHIP_CHALLENGE') && !turningSuperstar) {
                this.showToast('Select a turning superstar', 'error');
                return;
            }

            if (confirm(`Confirm faction breakup via ${breakupType}?`)) {
                this.initiateFactionBreakup(factionId, breakupType, turningSuperstar);
                this.renderFactionBreakupManager();
            }
        };
    }

    window.applyFactionSystemMixin = applyFactionSystemMixin;
})();
