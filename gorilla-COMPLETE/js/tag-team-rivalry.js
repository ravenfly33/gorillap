(function () {
    function applyTagTeamRivalryMixin(app) {
        if (!app) return;

        // Create tag team rivalry
        app.createTagTeamRivalry = function (team1, team2, brand, weeks = 6) {
            // team1 and team2 should be arrays of 2 wrestler names each
            if (!Array.isArray(team1) || team1.length !== 2 || 
                !Array.isArray(team2) || team2.length !== 2) {
                this.showToast('Tag team rivalries require 2 wrestlers per team', 'error');
                return false;
            }

            const storyline = {
                id: Date.now(),
                brand: brand,
                type: 'tag_team',
                team1: team1,
                team2: team2,
                wrestlers: [...team1, ...team2], // All 4 involved
                intensity: 2,
                currentWeek: 1,
                totalWeeks: weeks,
                active: true,
                notes: `TAG TEAM RIVALRY: ${team1.join(' & ')} vs ${team2.join(' & ')}`,
                weekPlan: this.generateTagTeamRivalryPlan(team1, team2, weeks)
            };

            const storylines = this.getStorylines();
            storylines.push(storyline);
            this.saveStorylines(storylines);

            this.showToast(`Tag Team Rivalry Created: ${weeks} weeks`, 'success');
            return true;
        };

        // Generate tag team rivalry plan
        app.generateTagTeamRivalryPlan = function (team1, team2, weeks) {
            const plan = [];

            plan.push({
                week: 1,
                action: 'Tag Team Match',
                matchType: 'Tag Team',
                participants: `${team1.join(' & ')} vs ${team2.join(' & ')}`
            });

            if (weeks >= 2) {
                plan.push({
                    week: 2,
                    action: 'Singles Match (Member 1)',
                    matchType: 'Singles',
                    participants: `${team1[0]} vs ${team2[0]}`
                });
            }

            if (weeks >= 3) {
                plan.push({
                    week: 3,
                    action: 'Singles Match (Member 2)',
                    matchType: 'Singles',
                    participants: `${team1[1]} vs ${team2[1]}`
                });
            }

            if (weeks >= 4) {
                plan.push({
                    week: 4,
                    action: 'Tag Team Rematch',
                    matchType: 'Tag Team',
                    participants: `${team1.join(' & ')} vs ${team2.join(' & ')}`
                });
            }

            if (weeks >= 5) {
                plan.push({
                    week: 5,
                    action: 'Backstage Brawl',
                    matchType: 'Promo',
                    participants: 'All 4 wrestlers'
                });
            }

            if (weeks >= 6) {
                plan.push({
                    week: 6,
                    action: 'Blow-Off Match',
                    matchType: 'Tornado Tag or Tables',
                    participants: `${team1.join(' & ')} vs ${team2.join(' & ')}`
                });
            }

            return plan;
        };

        // Split tag team rivalry to singles
        app.splitTagRivalryToSingles = function (rivalryId) {
            const storylines = this.getStorylines();
            const rivalry = storylines.find(s => s.id === rivalryId);

            if (!rivalry || rivalry.type !== 'tag_team') {
                this.showToast('Invalid tag team rivalry', 'error');
                return false;
            }

            // Create two singles rivalries
            const singles1 = {
                id: Date.now(),
                brand: rivalry.brand,
                type: 'singles',
                wrestlers: [rivalry.team1[0], rivalry.team2[0]],
                intensity: rivalry.intensity,
                currentWeek: 1,
                totalWeeks: 4,
                active: true,
                notes: `Singles feud from tag team split`,
                origin: `tag_split_${rivalryId}`
            };

            const singles2 = {
                id: Date.now() + 1,
                brand: rivalry.brand,
                type: 'singles',
                wrestlers: [rivalry.team1[1], rivalry.team2[1]],
                intensity: rivalry.intensity,
                currentWeek: 1,
                totalWeeks: 4,
                active: true,
                notes: `Singles feud from tag team split`,
                origin: `tag_split_${rivalryId}`
            };

            // Deactivate original
            rivalry.active = false;
            rivalry.notes += ' [Split to singles]';

            storylines.push(singles1, singles2);
            this.saveStorylines(storylines);

            this.showToast('Tag rivalry split into 2 singles feuds', 'success');
            return true;
        };

        // Suggest tag team matches
        app.suggestTagTeamMatches = function () {
            const roster = this.getRoster(this.currentBrand);
            
            // Find wrestlers without tag partner
            const singles = roster.filter(w => !w.tagPartner);
            
            // Suggest random pairings
            const suggestions = [];
            for (let i = 0; i < singles.length - 1; i += 2) {
                suggestions.push({
                    team: [singles[i].name, singles[i + 1]?.name],
                    combined_rating: (singles[i].overall || 75) + (singles[i + 1]?.overall || 75)
                });
            }

            return suggestions.sort((a, b) => b.combined_rating - a.combined_rating).slice(0, 5);
        };

        // Form tag team
        app.formTagTeam = function (wrestler1, wrestler2, teamName = null) {
            const roster = this.getRoster(this.currentBrand);
            
            const w1 = roster.find(w => w.name === wrestler1);
            const w2 = roster.find(w => w.name === wrestler2);

            if (!w1 || !w2) {
                this.showToast('Wrestlers not found', 'error');
                return false;
            }

            const name = teamName || `${wrestler1} & ${wrestler2}`;

            w1.tagPartner = wrestler2;
            w1.tagTeamName = name;
            w2.tagPartner = wrestler1;
            w2.tagTeamName = name;

            this.saveRoster(this.currentBrand, roster);
            this.showToast(`Tag Team Formed: ${name}`, 'success');

            return true;
        };

        // Break up tag team
        app.breakUpTagTeam = function (wrestler1, wrestler2, createRivalry = false) {
            const roster = this.getRoster(this.currentBrand);
            
            const w1 = roster.find(w => w.name === wrestler1);
            const w2 = roster.find(w => w.name === wrestler2);

            if (!w1 || !w2) return false;

            delete w1.tagPartner;
            delete w1.tagTeamName;
            delete w2.tagPartner;
            delete w2.tagTeamName;

            this.saveRoster(this.currentBrand, roster);

            if (createRivalry) {
                // Create rivalry from breakup
                const storyline = {
                    id: Date.now(),
                    brand: this.currentBrand,
                    wrestlers: [wrestler1, wrestler2],
                    intensity: 3,
                    currentWeek: 1,
                    totalWeeks: 6,
                    active: true,
                    notes: `TAG TEAM BREAKUP: Former partners feud`,
                    origin: 'tag_breakup'
                };

                const storylines = this.getStorylines();
                storylines.push(storyline);
                this.saveStorylines(storylines);
            }

            this.showToast(`Tag Team Dissolved${createRivalry ? ' - Rivalry Created' : ''}`, 'success');
            return true;
        };

        // Get all tag teams
        app.getAllTagTeams = function (brand = null) {
            const brands = brand ? [brand] : (this.dataCache.brands || []);
            const teams = [];

            brands.forEach(b => {
                const roster = this.getRoster(b);
                const seen = new Set();

                roster.forEach(w => {
                    if (w.tagPartner && !seen.has(w.name)) {
                        teams.push({
                            name: w.tagTeamName || `${w.name} & ${w.tagPartner}`,
                            members: [w.name, w.tagPartner],
                            brand: b
                        });
                        seen.add(w.name);
                        seen.add(w.tagPartner);
                    }
                });
            });

            return teams;
        };
    }

    window.applyTagTeamRivalryMixin = applyTagTeamRivalryMixin;
})();
