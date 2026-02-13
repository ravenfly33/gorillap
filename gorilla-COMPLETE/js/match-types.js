(function () {
    function applyMatchTypesMixin(app) {
        if (!app) return;

        // Complete WWE 2K25 match type library
        app.matchTypes = {
            // Standard Matches
            SINGLES: { name: 'Singles', participants: 2, category: 'Standard', heat: 1 },
            TAG_TEAM: { name: 'Tag Team', participants: 4, category: 'Standard', heat: 2 },
            TRIPLE_THREAT: { name: 'Triple Threat', participants: 3, category: 'Standard', heat: 2 },
            FATAL_4_WAY: { name: 'Fatal 4-Way', participants: 4, category: 'Standard', heat: 3 },
            SIX_MAN_TAG: { name: '6-Man Tag', participants: 6, category: 'Standard', heat: 2 },
            EIGHT_MAN_TAG: { name: '8-Man Tag', participants: 8, category: 'Standard', heat: 2 },
            HANDICAP_2V1: { name: 'Handicap (2v1)', participants: 3, category: 'Standard', heat: 2 },
            HANDICAP_3V1: { name: 'Handicap (3v1)', participants: 4, category: 'Standard', heat: 3 },
            GAUNTLET: { name: 'Gauntlet', participants: '3+', category: 'Standard', heat: 3 },
            BATTLE_ROYAL: { name: 'Battle Royal', participants: '20-30', category: 'Standard', heat: 3 },
            ROYAL_RUMBLE: { name: 'Royal Rumble', participants: 30, category: 'Standard', heat: 5 },

            // Cage/Cell Matches
            STEEL_CAGE: { name: 'Steel Cage', participants: 2, category: 'Specialty', heat: 3 },
            HELL_IN_A_CELL: { name: 'Hell in a Cell', participants: 2, category: 'Specialty', heat: 5 },
            PUNJABI_PRISON: { name: 'Punjabi Prison', participants: 2, category: 'Specialty', heat: 4 },

            // Weapon Matches
            LADDER: { name: 'Ladder', participants: 2, category: 'Weapons', heat: 4 },
            TABLES: { name: 'Tables', participants: 2, category: 'Weapons', heat: 3 },
            TLC: { name: 'TLC', participants: 2, category: 'Weapons', heat: 5 },
            CHAIRS: { name: 'Chairs', participants: 2, category: 'Weapons', heat: 3 },
            KENDO_STICK: { name: 'Kendo Stick on a Pole', participants: 2, category: 'Weapons', heat: 2 },

            // Extreme Rules
            EXTREME_RULES: { name: 'Extreme Rules', participants: 2, category: 'Extreme', heat: 3 },
            NO_DQ: { name: 'No Disqualification', participants: 2, category: 'Extreme', heat: 2 },
            NO_HOLDS_BARRED: { name: 'No Holds Barred', participants: 2, category: 'Extreme', heat: 3 },
            FALLS_COUNT_ANYWHERE: { name: 'Falls Count Anywhere', participants: 2, category: 'Extreme', heat: 3 },
            LAST_MAN_STANDING: { name: 'Last Man Standing', participants: 2, category: 'Extreme', heat: 4 },
            I_QUIT: { name: 'I Quit', participants: 2, category: 'Extreme', heat: 4 },
            SUBMISSION: { name: 'Submission', participants: 2, category: 'Extreme', heat: 3 },
            STRAP: { name: 'Strap Match', participants: 2, category: 'Extreme', heat: 3 },
            
            // Timed Matches
            IRONMAN_30: { name: 'Ironman (30 min)', participants: 2, category: 'Timed', heat: 4 },
            IRONMAN_60: { name: 'Ironman (60 min)', participants: 2, category: 'Timed', heat: 5 },

            // Multi-Person Specialty
            ELIMINATION_CHAMBER: { name: 'Elimination Chamber', participants: 6, category: 'Specialty', heat: 5 },
            WARGAMES_MENS: { name: 'WarGames (Men)', participants: 8, category: 'Specialty', heat: 5 },
            WARGAMES_WOMENS: { name: 'WarGames (Women)', participants: 8, category: 'Specialty', heat: 5 },
            MONEY_IN_THE_BANK: { name: 'Money in the Bank', participants: 8, category: 'Specialty', heat: 5 },
            ELIMINATION_TAG: { name: 'Elimination Tag', participants: '6-8', category: 'Specialty', heat: 3 },

            // WWE-Specific
            AMBULANCE: { name: 'Ambulance Match', participants: 2, category: 'Gimmick', heat: 4 },
            CASKET: { name: 'Casket Match', participants: 2, category: 'Gimmick', heat: 4 },
            BURIED_ALIVE: { name: 'Buried Alive', participants: 2, category: 'Gimmick', heat: 5 },
            INFERNO: { name: 'Inferno Match', participants: 2, category: 'Gimmick', heat: 5 }
        };

        // Get match types by heat level
        app.getMatchTypesByHeat = function (heatLevel) {
            const types = [];
            
            for (const [key, match] of Object.entries(this.matchTypes)) {
                if (match.heat === heatLevel) {
                    types.push(match.name);
                }
            }

            return types.length > 0 ? types : [this.matchTypes.SINGLES.name];
        };

        // Get all match types for dropdown
        app.getAllMatchTypes = function () {
            return Object.values(this.matchTypes).map(m => m.name).sort();
        };

        // Get match types by category
        app.getMatchTypesByCategory = function (category) {
            const types = [];
            
            for (const [key, match] of Object.entries(this.matchTypes)) {
                if (match.category === category) {
                    types.push(match.name);
                }
            }

            return types;
        };

        // Enhanced match type selector for heat
        app.getMatchTypeByHeat = function (intensity) {
            const heatMap = {
                1: ['Singles', 'Tag Team'],
                2: ['Tag Team', 'Triple Threat', 'No DQ'],
                3: ['Steel Cage', 'Ladder', 'Falls Count Anywhere', 'Extreme Rules'],
                4: ['TLC', 'Last Man Standing', 'I Quit', 'Hell in a Cell'],
                5: ['Hell in a Cell', 'TLC', 'Elimination Chamber', 'WarGames (Men)', 'Ironman (60 min)']
            };

            const options = heatMap[intensity] || heatMap[1];
            return options[Math.floor(Math.random() * options.length)];
        };

        // Multi-person match builder
        app.buildMultiPersonMatch = function (participants, matchType) {
            // participants is an array of wrestler names
            const match = Object.values(this.matchTypes).find(m => m.name === matchType);
            
            if (!match) return null;

            const requiredCount = typeof match.participants === 'number' ? match.participants : 2;
            
            if (participants.length < requiredCount) {
                return {
                    error: `${matchType} requires ${requiredCount} participants, only ${participants.length} provided`
                };
            }

            // Format participants based on match type
            let formattedParticipants = '';

            if (matchType === 'Tag Team') {
                formattedParticipants = `${participants[0]} & ${participants[1]} vs ${participants[2]} & ${participants[3]}`;
            } else if (matchType === 'Triple Threat') {
                formattedParticipants = `${participants[0]} vs ${participants[1]} vs ${participants[2]}`;
            } else if (matchType === 'Fatal 4-Way') {
                formattedParticipants = `${participants[0]} vs ${participants[1]} vs ${participants[2]} vs ${participants[3]}`;
            } else if (matchType === '6-Man Tag') {
                formattedParticipants = `${participants[0]} & ${participants[1]} & ${participants[2]} vs ${participants[3]} & ${participants[4]} & ${participants[5]}`;
            } else if (matchType.includes('Handicap')) {
                formattedParticipants = `${participants.slice(0, -1).join(' & ')} vs ${participants[participants.length - 1]}`;
            } else {
                formattedParticipants = participants.join(' vs ');
            }

            return {
                matchType: matchType,
                participants: formattedParticipants,
                wrestlerCount: participants.length
            };
        };

        // Suggest match type based on context
        app.suggestMatchType = function (context) {
            // context: { rivalryIntensity, isTitle, isPPV, participantCount }
            
            if (context.isPPV && context.isTitle && context.rivalryIntensity >= 4) {
                return this.getMatchTypeByHeat(5); // Blow-off match
            }

            if (context.participantCount === 3) {
                return 'Triple Threat';
            }

            if (context.participantCount === 4 && !context.isTag) {
                return 'Fatal 4-Way';
            }

            if (context.participantCount === 4 && context.isTag) {
                return 'Tag Team';
            }

            if (context.isTitle && context.rivalryIntensity >= 3) {
                return this.getMatchTypeByHeat(context.rivalryIntensity);
            }

            return 'Singles';
        };

        // Match type picker UI
        app.openMatchTypePicker = function (callback) {
            const categories = ['Standard', 'Specialty', 'Weapons', 'Extreme', 'Timed', 'Gimmick'];
            
            let html = '<div class="match-type-picker">';
            html += '<h3>Select Match Type</h3>';
            
            categories.forEach(cat => {
                const types = this.getMatchTypesByCategory(cat);
                if (types.length > 0) {
                    html += `<div class="match-type-category">`;
                    html += `<h4>${cat}</h4>`;
                    html += '<div class="match-type-options">';
                    types.forEach(type => {
                        html += `<button class="match-type-btn" onclick="app.selectMatchType('${type}')">${type}</button>`;
                    });
                    html += '</div></div>';
                }
            });
            
            html += '</div>';
            
            // This would be displayed in a modal
            return html;
        };
    }

    window.applyMatchTypesMixin = applyMatchTypesMixin;
})();
