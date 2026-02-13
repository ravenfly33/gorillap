(function () {
    function applyDraftSystemMixin(app) {
        if (!app) return;

        // Initialize draft
        app.initializeDraft = function (draftType = 'random') {
            const draftState = {
                type: draftType, // 'random' or 'manual'
                currentRound: 1,
                totalRounds: 5,
                currentPick: 1,
                draftOrder: [],
                picks: [],
                freeAgents: [],
                started: false,
                completed: false
            };

            // Set draft order
            draftState.draftOrder = this.dataCache.brands || [];

            // Create free agent pool (all wrestlers)
            for (const brand of (this.dataCache.brands || [])) {
                const roster = this.getRoster(brand);
                roster.forEach(w => {
                    draftState.freeAgents.push({
                        ...w,
                        previousBrand: brand
                    });
                });
            }

            // Clear current rosters
            for (const brand of (this.dataCache.brands || [])) {
                this.saveRoster(brand, []);
            }

            this.draftState = draftState;
            this.saveDraftState();

            return draftState;
        };

        // Make draft pick
        app.makeDraftPick = function (wrestlerId) {
            if (!this.draftState || this.draftState.completed) {
                this.showToast('No active draft', 'error');
                return false;
            }

            const wrestler = this.draftState.freeAgents.find(w => 
                w.name === wrestlerId || w.id === wrestlerId
            );

            if (!wrestler) {
                this.showToast('Wrestler not available', 'error');
                return false;
            }

            // Current picking brand
            const pickingBrand = this.draftState.draftOrder[
                (this.draftState.currentPick - 1) % this.draftState.draftOrder.length
            ];

            // Record pick
            this.draftState.picks.push({
                round: this.draftState.currentRound,
                pick: this.draftState.currentPick,
                brand: pickingBrand,
                wrestler: wrestler.name,
                overall: wrestler.overall
            });

            // Add to brand roster
            const roster = this.getRoster(pickingBrand);
            roster.push({
                ...wrestler,
                brand: pickingBrand
            });
            delete roster[roster.length - 1].previousBrand;
            this.saveRoster(pickingBrand, roster);

            // Remove from free agents
            this.draftState.freeAgents = this.draftState.freeAgents.filter(w => 
                w.name !== wrestler.name
            );

            // Advance pick
            this.draftState.currentPick++;
            
            // Check if round complete
            if (this.draftState.currentPick > this.draftState.draftOrder.length * this.draftState.currentRound) {
                this.draftState.currentRound++;
            }

            // Check if draft complete
            if (this.draftState.currentRound > this.draftState.totalRounds) {
                this.draftState.completed = true;
                this.completeDraft();
            }

            this.saveDraftState();
            return true;
        };

        // Auto-draft (AI picks for brand)
        app.autoDraftPick = function () {
            if (!this.draftState || this.draftState.completed) return false;

            // Pick highest rated available
            const available = [...this.draftState.freeAgents]
                .sort((a, b) => (b.overall || 0) - (a.overall || 0));

            if (available.length > 0) {
                return this.makeDraftPick(available[0].name);
            }

            return false;
        };

        // Complete draft
        app.completeDraft = function () {
            // Assign remaining free agents randomly
            this.draftState.freeAgents.forEach((wrestler, idx) => {
                const brand = this.draftState.draftOrder[idx % this.draftState.draftOrder.length];
                const roster = this.getRoster(brand);
                roster.push({
                    ...wrestler,
                    brand: brand
                });
                delete roster[roster.length - 1].previousBrand;
                this.saveRoster(brand, roster);
            });

            this.draftState.freeAgents = [];
            this.showToast('Draft Complete!', 'success');
            this.saveDraftState();
        };

        // Trade wrestler
        app.tradeWrestler = function (wrestlerName, fromBrand, toBrand) {
            const fromRoster = this.getRoster(fromBrand);
            const toRoster = this.getRoster(toBrand);

            const wrestlerIndex = fromRoster.findIndex(w => w.name === wrestlerName);
            
            if (wrestlerIndex === -1) {
                this.showToast('Wrestler not found on source brand', 'error');
                return false;
            }

            const wrestler = fromRoster.splice(wrestlerIndex, 1)[0];
            wrestler.brand = toBrand;
            toRoster.push(wrestler);

            this.saveRoster(fromBrand, fromRoster);
            this.saveRoster(toBrand, toRoster);

            this.showToast(`${wrestlerName} traded to ${toBrand}`, 'success');
            return true;
        };

        // Render draft board
        app.renderDraftBoard = function () {
            const container = document.getElementById('draftBoard');
            if (!container) return;

            if (!this.draftState) {
                container.innerHTML = `
                    <div class="draft-setup">
                        <h3>Start Draft</h3>
                        <button onclick="app.initializeDraft('random')">Random Draft</button>
                        <button onclick="app.initializeDraft('manual')">Manual Draft</button>
                    </div>
                `;
                return;
            }

            let html = `
                <div class="draft-board">
                    <div class="draft-header">
                        <h3>Draft - Round ${this.draftState.currentRound} of ${this.draftState.totalRounds}</h3>
                        ${!this.draftState.completed ? `
                            <div class="draft-current-pick">
                                Pick ${this.draftState.currentPick}: 
                                <strong>${this.draftState.draftOrder[(this.draftState.currentPick - 1) % this.draftState.draftOrder.length]}</strong>
                            </div>
                        ` : '<div class="draft-complete">Draft Complete!</div>'}
                    </div>

                    ${!this.draftState.completed ? `
                        <div class="draft-free-agents">
                            <h4>Available Wrestlers</h4>
                            <div class="free-agent-grid">
                                ${this.draftState.freeAgents.slice(0, 20).map(w => `
                                    <div class="free-agent-card" onclick="app.makeDraftPick('${w.name}')">
                                        <div class="free-agent-name">${w.name}</div>
                                        <div class="free-agent-overall">${w.overall || 75} OVR</div>
                                        <div class="free-agent-division">${w.division || 'Midcard'}</div>
                                    </div>
                                `).join('')}
                            </div>
                            <button onclick="app.autoDraftPick()">Auto-Pick Best Available</button>
                        </div>
                    ` : ''}

                    <div class="draft-results">
                        <h4>Draft Picks</h4>
                        <table class="draft-table">
                            <thead>
                                <tr>
                                    <th>Round</th>
                                    <th>Pick</th>
                                    <th>Brand</th>
                                    <th>Wrestler</th>
                                    <th>OVR</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${this.draftState.picks.slice().reverse().slice(0, 20).map(pick => `
                                    <tr>
                                        <td>${pick.round}</td>
                                        <td>${pick.pick}</td>
                                        <td class="brand-${pick.brand.toLowerCase()}">${pick.brand}</td>
                                        <td>${pick.wrestler}</td>
                                        <td>${pick.overall || 75}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            container.innerHTML = html;
        };

        // Save draft state
        app.saveDraftState = function () {
            if (this.draftState) {
                localStorage.setItem('draftState', JSON.stringify(this.draftState));
            }
        };

        // Load draft state
        app.loadDraftState = function () {
            const saved = localStorage.getItem('draftState');
            if (saved) {
                this.draftState = JSON.parse(saved);
            }
        };
    }

    window.applyDraftSystemMixin = applyDraftSystemMixin;
})();
