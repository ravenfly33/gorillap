(function () {
    function applyRosterMixin(app) {
        if (!app) return;
        // Input validation helper
        app.validateWrestlerName = function(name) {
            if (!name || typeof name !== 'string') {
                return { valid: false, error: 'Name is required' };
            }
            const trimmed = name.trim();
            if (trimmed.length === 0) {
                return { valid: false, error: 'Name cannot be empty' };
            }
            if (trimmed.length > 50) {
                return { valid: false, error: 'Name too long (max 50 characters)' };
            }
            return { valid: true, name: trimmed };
        };


        app.saveRosterDebounced = null;

        app.initRosterOptimizations = function () {
            if (this.saveRosterDebounced) return;

            if (typeof this.debounce === 'function') {
                this.saveRosterDebounced = this.debounce(async (brand, roster) => {
                    if (this.saveRosterToDb) {
                        await this.saveRosterToDb(brand, roster);
                    }
                }, 500);
            }

            this.rosterPageSize = 50;
            this.rosterCurrentPage = 0;
        };

        app.setRosterPage = function (page) {
            if (typeof page !== 'number' || page < 0) page = 0;
            this.rosterCurrentPage = page;
            this.renderRosterTable(this.getRoster(this.currentBrand));
        };

        app.renderPaginationControls = function (totalCount, page) {
            const pageSize = this.rosterPageSize || 50;
            const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
            const current = Math.min(Math.max(0, page), totalPages - 1);

            const prevDisabled = current === 0 ? 'disabled' : '';
            const nextDisabled = current >= totalPages - 1 ? 'disabled' : '';

            return `
                <div class="roster-pagination" style="display:flex;justify-content:center;align-items:center;gap:10px;margin-top:14px;">
                    <button class="roster-btn" ${prevDisabled} onclick="app.setRosterPage(${current - 1})">Prev</button>
                    <div style="font-size:12px;color:var(--text-tertiary);">Page ${current + 1} / ${totalPages}</div>
                    <button class="roster-btn" ${nextDisabled} onclick="app.setRosterPage(${current + 1})">Next</button>
                </div>
            `;
        };

        app.renderRosterPaginated = function (roster, page = 0) {
            const pageSize = this.rosterPageSize || 50;
            const start = page * pageSize;
            const end = start + pageSize;
            const pageRoster = roster.slice(start, end);

            const cardHTML = pageRoster.map((wrestler) => {
                const realIndex = this._rosterLastFull ? this._rosterLastFull.indexOf(wrestler) : roster.indexOf(wrestler);
                const rank = wrestler.power_ranking || '-';
                const rankClass = typeof rank === 'number' && rank <= 3 ? 'top' : '';
                const momentum = this.clamp(Number(wrestler.momentum ?? 50), 0, 100);
                const championIcon = wrestler.championship ? '<span class="superstar-champion-icon">C</span>' : '';
                const injuredLayer = wrestler.status === 'Injured'
                    ? '<div class="superstar-injured-overlay"></div><div class="superstar-injured-banner">Medically Unfit</div>'
                    : '';

                return `
                    <article class="superstar-card ${wrestler.championship ? 'champion' : ''}">
                        ${injuredLayer}
                        ${championIcon}
                        <span class="superstar-rank-badge ${rankClass}">${rank}</span>
                        <div class="superstar-card-body">
                            <button class="superstar-edit-btn" onclick="app.openSuperstarCardEditor(${realIndex})">EDIT</button>
                            <div class="superstar-name">${this.escapeHtml(wrestler.name)}</div>
                            <div class="superstar-meta">
                                <span>${this.escapeHtml(wrestler.status || 'Midcard')}</span>
                                <span>W ${wrestler.wins || 0} · L ${wrestler.losses || 0}</span>
                            </div>
                            <div class="superstar-momentum">
                                <div class="superstar-momentum-track">
                                    <div class="superstar-momentum-fill" style="width:${momentum}%;"></div>
                                </div>
                            </div>
                        </div>
                    </article>
                `;
            }).join('');

            const pagination = roster.length > pageSize
                ? this.renderPaginationControls(roster.length, page)
                : '';

            return `<div class="superstar-grid filtering">${cardHTML}</div>${pagination}`;
        };

        app.initRosterOptimizations();

        app.escapeHtml = function (text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        };

        // ===== Roster helpers / rankings / injuries =====
        app.isInjuryAction = function (rivalryAction) {
            const injuryActions = ['injury attack', 'chair shot', 'table powerbomb'];
            return injuryActions.includes((rivalryAction || '').trim().toLowerCase());
        };

        app.isTitleHolder = function (wrestler) {
            if (!wrestler) return false;
            if (wrestler.titleHolder === true) return true;
            return typeof wrestler.championship === 'string' && wrestler.championship.trim().length > 0;
        };

        app.findRosterIndexByIdentifier = function (roster, identifier) {
            if (!identifier) return -1;
            const needle = identifier.trim().toLowerCase();
            if (!needle) return -1;

            let idx = roster.findIndex((w) => (w.name || '').trim().toLowerCase() === needle);
            if (idx !== -1) return idx;

            idx = roster.findIndex((w) => (w.name || '').toLowerCase().includes(needle) || needle.includes((w.name || '').toLowerCase()));
            return idx;
        };

        app.isSuperstarInjured = function (identifier) {
            if (!identifier) return false;
            const roster = this.getRoster();
            const idx = this.findRosterIndexByIdentifier(roster, identifier);
            if (idx === -1) return false;
            return roster[idx].status === 'Injured';
        };

        app.getMedicallyUnfitNamesFromText = function (rawText) {
            const text = (rawText || '').toLowerCase();
            if (!text) return [];
            const roster = this.getRoster();
            return roster
                .filter((w) => w.status === 'Injured' && (w.name || '').trim())
                .map((w) => w.name)
                .filter((name) => text.includes(name.toLowerCase()));
        };

        app.recalculatePowerRankings = function (roster) {
            const scored = roster.map((wrestler) => {
                const wins = Number(wrestler.wins || 0);
                const momentum = this.clamp(Number(wrestler.momentum ?? 50), 0, 100);
                const titleBonus = this.isTitleHolder(wrestler) ? 15 : 0;
                const rankingScore = (wins * 3) + (momentum / 10) + titleBonus;

                wrestler.momentum = Math.round(momentum);
                wrestler.power_ranking_score = Number(rankingScore.toFixed(1));
                return wrestler;
            });

            const sorted = [...scored].sort((a, b) => b.power_ranking_score - a.power_ranking_score);
            sorted.forEach((w, i) => {
                w.power_ranking = i + 1;
            });

            return scored;
        };

        app.processMatchResult = async function (winnerId, loserId, rivalryAction) {
            const roster = this.getRoster();
            const winnerIndex = this.findRosterIndexByIdentifier(roster, winnerId);
            const loserIndex = this.findRosterIndexByIdentifier(roster, loserId);

            if (winnerIndex === -1 || loserIndex === -1 || winnerIndex === loserIndex) {
                this.showToast('Could not process result: check winner/loser names', 'error');
                return false;
            }

            const winner = roster[winnerIndex];
            const loser = roster[loserIndex];

            winner.wins = Math.max(0, (winner.wins || 0) + 1);
            loser.losses = Math.max(0, (loser.losses || 0) + 1);

            winner.momentum = this.clamp((winner.momentum ?? 50) + 10, 0, 100);
            loser.momentum = this.clamp((loser.momentum ?? 50) - 5, 0, 100);

            if (this.isInjuryAction(rivalryAction)) {
                loser.status = 'Injured';
                loser.recovery_weeks = 3;
            }

            this.recalculatePowerRankings(roster);
            await this.saveRoster(this.currentBrand, roster);
            this.renderRosterTable(roster);
            const overlay = document.getElementById('rosterOverlay');
            if (overlay && overlay.classList.contains('active')) this.renderOverlayTable();
            return true;
        };

        app.logMatchResultSmart = async function (match, winner) {
            if (!match || !winner) return;

            const participantsRaw = (match.participants || '').toString();
            const parts = participantsRaw.split(/\s+vs\s+/i).map((p) => p.trim()).filter(Boolean);
            const loser = parts.find((p) => p.toLowerCase() !== winner.toLowerCase());
            if (!loser) {
                this.showToast('Could not determine loser from match participants', 'error');
                return;
            }

            await this.processMatchResult(winner, loser, match.rivalryAction || '');

            const rosterAfter = this.getRoster(this.currentBrand);
            const winnerIndex = this.findRosterIndexByIdentifier(rosterAfter, winner);
            const loserIndex = this.findRosterIndexByIdentifier(rosterAfter, loser);
            const winnerWrestler = winnerIndex !== -1 ? rosterAfter[winnerIndex] : null;
            const loserWrestler = loserIndex !== -1 ? rosterAfter[loserIndex] : null;

            const pushRecent = (wrestler, opponentName) => {
                if (!wrestler) return;
                wrestler.recentOpponents = wrestler.recentOpponents || [];
                wrestler.recentOpponents.unshift(opponentName);
                if (wrestler.recentOpponents.length > 5) wrestler.recentOpponents.pop();
            };
            pushRecent(winnerWrestler, loser);
            pushRecent(loserWrestler, winner);
            await this.saveRoster(this.currentBrand, rosterAfter);

            const rivalry = (this.storylines || []).find((s) =>
                s && s.active && Array.isArray(s.wrestlers)
                && s.wrestlers.some((w) => (w || '').toLowerCase() === winner.toLowerCase())
                && s.wrestlers.some((w) => (w || '').toLowerCase() === loser.toLowerCase())
            );

            if (rivalry) {
                rivalry.history = rivalry.history || [];
                rivalry.history.push({
                    week: rivalry.currentWeek,
                    action: 'Match Result',
                    winner: winner,
                    loser: loser,
                    matchType: match.matchType,
                    date: new Date().toISOString()
                });

                if (typeof this.suggestNextRivalryStep === 'function') {
                    this.suggestNextRivalryStep(rivalry, winner);
                }

                if (this.saveStorylinesToDb) await this.saveStorylinesToDb(this.storylines);
                else if (this.saveStorylines) await this.saveStorylines(this.storylines);
            }

            if (typeof this.updateMomentumAfterMatch === 'function') {
                await this.updateMomentumAfterMatch(winner, loser, match);
            }

            const roster = this.getRoster(this.currentBrand);
            this.recalculatePowerRankings(roster);
            await this.saveRoster(this.currentBrand, roster);

            if (typeof this.showMatchResultNotification === 'function') {
                this.showMatchResultNotification(winner, loser, rivalry);
            }
        };

        app.suggestNextRivalryStep = function (rivalry, recentWinner) {
            const getMatchType = () => {
                if (typeof this.getMatchTypeByHeat === 'function') return this.getMatchTypeByHeat(5);
                return 'Hell in a Cell';
            };

            const suggestions = {
                1: `Low heat. Consider: ${recentWinner} cuts a promo next week.`,
                2: `Building heat. Suggestion: Loser attacks ${recentWinner} backstage.`,
                3: `Medium heat. Suggestion: Contract signing for rematch.`,
                4: `High heat! Suggestion: Escalate to ${getMatchType()} at next PPV.`,
                5: `Blow-off territory. Book Hell in a Cell at PPV to end this.`
            };

            const intensity = Number(rivalry?.intensity || 1);
            const suggestion = suggestions[intensity] || suggestions[1];

            if (!Array.isArray(this.notifications)) this.notifications = [];
            this.notifications.push({
                type: 'info',
                title: 'Rivalry Update',
                message: `${(rivalry.wrestlers || []).join(' vs ')} - ${suggestion}`,
                action: () => this.openStorylineDetail(rivalry.id)
            });

            if (typeof this.renderNotifications === 'function') this.renderNotifications();
        };

        app.updateMomentumAfterMatch = async function (winner, loser) {
            const roster = this.getRoster(this.currentBrand);
            const winnerIndex = this.findRosterIndexByIdentifier(roster, winner);
            const loserIndex = this.findRosterIndexByIdentifier(roster, loser);

            const winnerWrestler = winnerIndex !== -1 ? roster[winnerIndex] : null;
            const loserWrestler = loserIndex !== -1 ? roster[loserIndex] : null;

            if (winnerWrestler) {
                const prevWins = Number(winnerWrestler.previousWins || 0);
                const winsNow = Number(winnerWrestler.wins || 0);
                const recentWins = winsNow - prevWins;
                if (recentWins >= 2) {
                    winnerWrestler.momentum_state = 'rising';
                    winnerWrestler.momentum = this.clamp(Number(winnerWrestler.momentum ?? 50) + 8, 0, 100);
                }

                const winnerPower = Number(winnerWrestler.power_ranking_score || 0);
                const loserPower = Number(loserWrestler?.power_ranking_score || 0);
                if (loserWrestler && loserPower > winnerPower + 10) {
                    winnerWrestler.momentum_state = 'rising';
                    winnerWrestler.momentum = this.clamp(Number(winnerWrestler.momentum ?? 50) + 10, 0, 100);
                }

                winnerWrestler.previousWins = winsNow;
            }

            if (loserWrestler) {
                const prevLosses = Number(loserWrestler.previousLosses || 0);
                const lossesNow = Number(loserWrestler.losses || 0);
                const recentLosses = lossesNow - prevLosses;
                if (recentLosses >= 3) {
                    loserWrestler.momentum_state = 'falling';
                    loserWrestler.momentum = this.clamp(Number(loserWrestler.momentum ?? 50) - 8, 0, 100);
                }
                loserWrestler.previousLosses = lossesNow;
            }

            await this.saveRoster(this.currentBrand, roster);
        };

        app.showMatchResultNotification = function (winner, loser, rivalry) {
            let message = `${winner} def. ${loser}`;
            if (rivalry) {
                message += `\n\nRivalry: Week ${rivalry.currentWeek}/${rivalry.totalWeeks}\nIntensity: ${rivalry.intensity}/5`;
            }
            this.showToast(message, 'success');
        };

        app.selectOpponentByDivision = function (wrestler, roster) {
            if (!wrestler || !Array.isArray(roster)) return null;

            const normalizeDivision = (value) => (value || '').toString().trim().toLowerCase().replace(/\s+/g, '-');
            const normalizeAlignment = (value) => (value || '').toString().trim().toLowerCase();
            const getPower = (w) => {
                const direct = Number(w?.powerRanking ?? w?.power_ranking_score ?? w?.power_ranking ?? w?.overall ?? 75);
                return Number.isFinite(direct) ? direct : 75;
            };

            const baseDivision = normalizeDivision(wrestler.division);
            const basePower = getPower(wrestler);
            const baseAlignment = normalizeAlignment(wrestler.alignment);

            let candidates = roster.filter(w =>
                w.name !== wrestler.name &&
                normalizeDivision(w.division) === baseDivision &&
                Math.abs(getPower(w) - basePower) < 15
            );

            if (candidates.length === 0) {
                const divisionTiers = {
                    'main-event': ['main-event', 'midcard'],
                    'midcard': ['midcard', 'main-event', 'tag-team'],
                    'tag-team': ['tag-team', 'midcard'],
                    'cruiser': ['cruiser', 'midcard'],
                    'women': ['women']
                };

                const allowedDivisions = divisionTiers[baseDivision] || [baseDivision];
                candidates = roster.filter(w =>
                    w.name !== wrestler.name &&
                    allowedDivisions.includes(normalizeDivision(w.division)) &&
                    Math.abs(getPower(w) - basePower) < 20
                );
            }

            const opposites = candidates.filter(w => {
                const a = normalizeAlignment(w.alignment);
                if (!baseAlignment || !a) return false;
                return (baseAlignment === 'face' && a === 'heel') ||
                    (baseAlignment === 'heel' && a === 'face');
            });

            const recentOpponents = (wrestler.recentOpponents || []).slice(0, 3);
            const freshOpponents = (opposites.length > 0 ? opposites : candidates).filter(w =>
                !recentOpponents.includes(w.name)
            );

            const finalCandidates = freshOpponents.length > 0 ? freshOpponents :
                opposites.length > 0 ? opposites : candidates;

            return finalCandidates.length > 0 ? finalCandidates[0] : (roster.length > 0 ? roster[0] : null);
        };

        app.logMatch = async function (winner, loser) {
            const roster = this.getRoster(this.currentBrand);

            const winnerWrestler = roster.find(w => w.name === winner);
            const loserWrestler = roster.find(w => w.name === loser);
            
            if (!winnerWrestler) {
                console.warn(`Winner "${winner}" not found in ${this.currentBrand} roster`);
                if (typeof this.showToast === 'function') {
                    this.showToast(`Wrestler "${winner}" not found in ${this.currentBrand} roster`, 'error');
                }
                return;
            }
            
            if (!loserWrestler) {
                console.warn(`Loser "${loser}" not found in ${this.currentBrand} roster`);
                if (typeof this.showToast === 'function') {
                    this.showToast(`Wrestler "${loser}" not found in ${this.currentBrand} roster`, 'error');
                }
                return;
            }

            if (winnerWrestler) {
                winnerWrestler.wins = (winnerWrestler.wins || 0) + 1;
                winnerWrestler.recentOpponents = winnerWrestler.recentOpponents || [];
                winnerWrestler.recentOpponents.unshift(loser);
                if (winnerWrestler.recentOpponents.length > 5) {
                    winnerWrestler.recentOpponents.pop();
                }
            }

            if (loserWrestler) {
                loserWrestler.losses = (loserWrestler.losses || 0) + 1;
                loserWrestler.recentOpponents = loserWrestler.recentOpponents || [];
                loserWrestler.recentOpponents.unshift(winner);
                if (loserWrestler.recentOpponents.length > 5) {
                    loserWrestler.recentOpponents.pop();
                }
            }

            await this.saveRoster(this.currentBrand, roster);
        };

        // ===== Brand filter buttons in roster tab =====
        app.setRosterBrandFilter = function (brand) {
            this.currentBrand = brand;
            this.syncRosterBrandFilterButtons();
            this.loadBrands();
            this.loadRoster(brand);
        };

        app.syncRosterBrandFilterButtons = function () {
            document.querySelectorAll('.roster-brand-filter-btn').forEach((btn) => {
                btn.classList.toggle('active', btn.dataset.brand === this.currentBrand);
            });
        };

        // ===== Roster CRUD / rendering =====
        app.getRoster = function (brand = this.currentBrand) {
            return this.deepClone(this.dataCache.superstars[brand] || []);
        };

        app.saveRoster = async function (brand, roster) {
            this.dataCache.superstars[brand] = this.deepClone(roster);
            if (this.saveRosterDebounced) this.saveRosterDebounced(brand, roster);
            else if (this.saveRosterToDb) await this.saveRosterToDb(brand, roster);
        };

        app.loadRoster = function (brand) {
            this.rosterSearch = '';
            if (typeof this.rosterCurrentPage === 'number') this.rosterCurrentPage = 0;
            const searchEl = document.getElementById('rosterSearch');
            if (searchEl) searchEl.value = '';
            const roster = this.getRoster(brand);
            this.renderRosterTable(roster);
        };

        app.onRosterSearch = function (value) {
            this.rosterSearch = value.toLowerCase();
            if (typeof this.rosterCurrentPage === 'number') this.rosterCurrentPage = 0;
            this.renderRosterTable(this.getRoster());
        };

        app.sortRosterBy = function (field) {
            if (this.rosterSortField === field) {
                this.rosterSortDir *= -1;
            } else {
                this.rosterSortField = field;
                this.rosterSortDir = 1;
            }
            if (typeof this.rosterCurrentPage === 'number') this.rosterCurrentPage = 0;
            this.renderRosterTable(this.getRoster());
        };

        // --- FULLSCREEN OVERLAY ---
        app.openRosterOverlay = function () {
            this.overlaySearch = '';
            this.overlayFilter = 'All';
            document.getElementById('overlayBrandName').textContent = this.currentBrand.toUpperCase();
            document.getElementById('overlaySearch').value = '';
            document.querySelectorAll('.overlay-pill').forEach((p) => {
                p.classList.toggle('active', p.dataset.filter === 'All');
            });
            document.getElementById('rosterOverlay').classList.add('active');
            this.renderOverlayTable();
            document.getElementById('overlaySearch').focus();
        };

        app.closeRosterOverlay = function () {
            document.getElementById('rosterOverlay').classList.remove('active');
            this.renderRosterTable(this.getRoster());
        };

        app.onOverlaySearch = function (value) {
            this.overlaySearch = value.toLowerCase();
            this.renderOverlayTable();
        };

        app.setOverlayFilter = function (filter, btn) {
            this.overlayFilter = filter;
            document.querySelectorAll('.overlay-pill').forEach((p) => p.classList.remove('active'));
            btn.classList.add('active');
            this.renderOverlayTable();
        };

        app.renderOverlayTable = function () {
            const allRoster = this.getRoster();
            let roster = allRoster.filter((w) => {
                const nameMatch = !this.overlaySearch || w.name.toLowerCase().includes(this.overlaySearch);
                let filterMatch = true;
                if (this.overlayFilter === 'Champion') filterMatch = !!w.championship;
                else if (this.overlayFilter === 'Face' || this.overlayFilter === 'Heel') filterMatch = w.alignment === this.overlayFilter;
                else if (this.overlayFilter !== 'All') filterMatch = w.status === this.overlayFilter;
                return nameMatch && filterMatch;
            });

            const countEl = document.getElementById('overlayCount');
            countEl.textContent = `Showing ${roster.length} of ${allRoster.length} wrestlers`;

            const container = document.getElementById('overlayTableContainer');
            if (roster.length === 0) {
                container.innerHTML = `<div style="padding:40px;text-align:center;color:var(--text-tertiary);">No wrestlers match your filter</div>`;
                return;
            }

            const getStatusDot = (status) => {
                const cls = status === 'Main Event' ? 'main-event' : status.toLowerCase().replace(' ', '-');
                return `<span class="status-dot ${cls}"></span>`;
            };

            const tableHTML = `
                <table class="roster-table">
                    <thead>
                        <tr>
                            <th class="sortable" onclick="app.sortRosterBy('name')">#</th>
                            <th class="sortable" onclick="app.sortRosterBy('name')">Name <span class="sort-arrow ${this.rosterSortField === 'name' ? 'active' : ''}">↕</span></th>
                            <th class="sortable" onclick="app.sortRosterBy('alignment')">Alignment <span class="sort-arrow ${this.rosterSortField === 'alignment' ? 'active' : ''}">↕</span></th>
                            <th class="sortable" onclick="app.sortRosterBy('status')">Status <span class="sort-arrow ${this.rosterSortField === 'status' ? 'active' : ''}">↕</span></th>
                            <th>Championship</th>
                            <th style="text-align:center;">W</th>
                            <th style="text-align:center;">L</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        ${roster.map((wrestler) => {
                            const realIndex = allRoster.indexOf(wrestler);
                            return `
                                <tr class="${wrestler.championship ? 'champion' : ''}">
                                    <td style="color:var(--text-tertiary);font-size:11px;width:28px;">${realIndex + 1}</td>
                                    <td class="wrestler-name">
                                        <input type="text" value="${this.escapeHtml(wrestler.name)}"
                                               onchange="app.updateWrestler(${realIndex}, 'name', this.value)"
                                               title="Click to edit">${wrestler.status === 'Injured' ? '<span class="injured-flag">INJURED</span>' : ''}
                                    </td>
                                    <td>
                                        <select onchange="app.updateWrestler(${realIndex}, 'alignment', this.value)">
                                            <option value="Face" ${wrestler.alignment === 'Face' ? 'selected' : ''}>Face</option>
                                            <option value="Heel" ${wrestler.alignment === 'Heel' ? 'selected' : ''}>Heel</option>
                                            <option value="Tweener" ${wrestler.alignment === 'Tweener' ? 'selected' : ''}>Tweener</option>
                                        </select>
                                    </td>
                                    <td>
                                        ${getStatusDot(wrestler.status)}
                                        <select onchange="app.updateWrestler(${realIndex}, 'status', this.value)" style="width:calc(100% - 16px)">
                                            <option value="Main Event" ${wrestler.status === 'Main Event' ? 'selected' : ''}>Main Event</option>
                                            <option value="Midcard" ${wrestler.status === 'Midcard' ? 'selected' : ''}>Midcard</option>
                                            <option value="Tag" ${wrestler.status === 'Tag' ? 'selected' : ''}>Tag</option>
                                            <option value="Jobber" ${wrestler.status === 'Jobber' ? 'selected' : ''}>Jobber</option>
                                            <option value="Injured" ${wrestler.status === 'Injured' ? 'selected' : ''}>Injured</option>
                                        </select>
                                    </td>
                                    <td>
                                        <input type="text" value="${this.escapeHtml(wrestler.championship || '')}"
                                               placeholder="None"
                                               onchange="app.updateWrestler(${realIndex}, 'championship', this.value)">
                                    </td>
                                    <td class="wl-cell">
                                        <span class="win-count">${wrestler.wins || 0}</span>
                                        <button class="wl-btn" onclick="app.adjustRecord(${realIndex},'wins',1)">+</button>
                                        <button class="wl-btn" onclick="app.adjustRecord(${realIndex},'wins',-1)">-</button>
                                    </td>
                                    <td class="wl-cell">
                                        <span class="loss-count">${wrestler.losses || 0}</span>
                                        <button class="wl-btn" onclick="app.adjustRecord(${realIndex},'losses',1)">+</button>
                                        <button class="wl-btn" onclick="app.adjustRecord(${realIndex},'losses',-1)">-</button>
                                    </td>
                                    <td>
                                        <button class="roster-delete-btn" onclick="app.deleteWrestlerAndRefreshOverlay(${realIndex})">×</button>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;

            container.innerHTML = tableHTML;
        };

        app.deleteWrestlerAndRefreshOverlay = function (index) {
            const roster = this.getRoster();
            roster.splice(index, 1);
            this.saveRoster(this.currentBrand, roster);
            this.renderOverlayTable();
            this.renderRosterTable(roster);
        };

        app.renderRosterTable = function (fullRoster) {
            const container = document.getElementById('rosterTableContainer');
            const countEl = document.getElementById('rosterCount');

            if (!fullRoster || fullRoster.length === 0) {
                container.innerHTML = `<div class="roster-empty"><p>No wrestlers added yet</p><button class="roster-btn" onclick="app.openBulkImport()">Import Roster</button></div>`;
                if (countEl) countEl.textContent = '';
                return;
            }

            let roster = this.rosterSearch
                ? fullRoster.filter((w) => w.name.toLowerCase().includes(this.rosterSearch))
                : fullRoster;

            roster = [...roster].sort((a, b) => {
                const valA = (a[this.rosterSortField] || '').toString().toLowerCase();
                const valB = (b[this.rosterSortField] || '').toString().toLowerCase();
                return valA < valB ? -this.rosterSortDir : valA > valB ? this.rosterSortDir : 0;
            });

            this._rosterLastFull = fullRoster;

            if (countEl) {
                countEl.textContent = this.rosterSearch
                    ? `${roster.length}/${fullRoster.length}`
                    : `${fullRoster.length} wrestlers`;
            }

            const page = typeof this.rosterCurrentPage === 'number' ? this.rosterCurrentPage : 0;
            container.innerHTML = this.renderRosterPaginated(roster, page);
        };

        app.openSuperstarCardEditor = function (index) {
            const roster = this.getRoster();
            const wrestler = roster[index];
            if (!wrestler) return;

            const wins = prompt(`Wins for ${wrestler.name}:`, wrestler.wins || 0);
            if (wins === null) return;
            const losses = prompt(`Losses for ${wrestler.name}:`, wrestler.losses || 0);
            if (losses === null) return;
            const momentum = prompt(`Momentum (0-100) for ${wrestler.name}:`, wrestler.momentum ?? 50);
            if (momentum === null) return;
            const status = prompt(`Status for ${wrestler.name} (Main Event, Midcard, Tag, Jobber, Injured):`, wrestler.status || 'Midcard');
            if (status === null) return;

            wrestler.wins = Math.max(0, parseInt(wins, 10) || 0);
            wrestler.losses = Math.max(0, parseInt(losses, 10) || 0);
            wrestler.momentum = this.clamp(parseInt(momentum, 10) || 0, 0, 100);
            wrestler.status = status;
            if (status === 'Injured' && !wrestler.recovery_weeks) wrestler.recovery_weeks = 3;
            if (status !== 'Injured') delete wrestler.recovery_weeks;

            this.recalculatePowerRankings(roster);
            this.saveRoster(this.currentBrand, roster);
            this.renderRosterTable(roster);
        };

        app.updateWrestler = function (index, field, value) {
            const roster = this.getRoster();
            if (roster[index]) {
                roster[index][field] = value;
                if (field === 'status') {
                    if (value === 'Injured' && !roster[index].recovery_weeks) roster[index].recovery_weeks = 3;
                    if (value !== 'Injured') delete roster[index].recovery_weeks;
                }
                this.recalculatePowerRankings(roster);
                this.saveRoster(this.currentBrand, roster);
                if (field === 'championship' || field === 'status') this.renderRosterTable(roster);
            }
        };

        app.adjustRecord = function (index, field, delta) {
            const roster = this.getRoster();
            if (roster[index]) {
                roster[index][field] = Math.max(0, (roster[index][field] || 0) + delta);
                this.recalculatePowerRankings(roster);
                this.saveRoster(this.currentBrand, roster);
                this.renderRosterTable(roster);
            }
        };

        app.deleteWrestler = function (index) {
            const roster = this.getRoster();
            roster.splice(index, 1);
            this.saveRoster(this.currentBrand, roster);
            this.renderRosterTable(roster);
        };

        app.clearRoster = function () {
            if (!confirm('Clear the entire roster for ' + this.currentBrand + '?')) return;
            this.saveRoster(this.currentBrand, []);
            this.renderRosterTable([]);
        };

        app.addSingleWrestler = function () {
            const name = prompt('Wrestler name:');
            if (!name) return;

            const sanitizedName = this.sanitizeInput ? this.sanitizeInput(name, 'name') : name.trim();
            if (!sanitizedName) return;

            if (this.validateWrestlerName && !this.validateWrestlerName(sanitizedName)) {
                this.showToast('Invalid wrestler name. Use only letters, numbers, spaces, hyphens.', 'error');
                return;
            }

            const roster = this.getRoster(this.currentBrand);
            if (roster.some(w => (w.name || '').toLowerCase() === sanitizedName.toLowerCase())) {
                this.showToast('Wrestler already exists in roster', 'error');
                return;
            }

            const overallStr = prompt('Overall rating (1-100):', '75');
            const overall = Math.max(1, Math.min(100, parseInt(overallStr) || 75));

            roster.push({
                name: sanitizedName,
                overall,
                alignment: 'Face',
                status: 'Midcard',
                championship: '',
                wins: 0,
                losses: 0,
                momentum: 50,
                power_ranking: 0,
                power_ranking_score: 0
            });
            this.recalculatePowerRankings(roster);
            this.saveRoster(this.currentBrand, roster);
            this.renderRosterTable(roster);
        };

        // ===== Bulk import =====
        app.openBulkImport = function () {
            document.getElementById('bulkImportModal').classList.add('active');
            document.getElementById('bulkImportText').value = '';
            document.getElementById('bulkImportText').focus();
        };

        app.closeBulkImport = function () {
            document.getElementById('bulkImportModal').classList.remove('active');
        };

        app.processBulkImport = function () {
            const text = document.getElementById('bulkImportText').value;
            const lines = text.split('\n').filter((line) => line.trim());
            const roster = [];
            const seen = new Set();
            let invalidCount = 0;
            let duplicateCount = 0;

            lines.forEach((line) => {
                let parts;
                if (line.includes('\t')) parts = line.split('\t').map((p) => p.trim());
                else if (line.includes(',')) parts = line.split(',').map((p) => p.trim());
                else if (line.includes('-')) parts = line.split('-').map((p) => p.trim());
                else parts = [line.trim()];

                if (parts.length >= 1 && parts[0]) {
                    const rawName = parts[0];
                    const sanitizedName = this.sanitizeInput ? this.sanitizeInput(rawName, 'name') : rawName.trim();
                    if (!sanitizedName) {
                        invalidCount++;
                        return;
                    }

                    if (this.validateWrestlerName && !this.validateWrestlerName(sanitizedName)) {
                        invalidCount++;
                        return;
                    }

                    const key = sanitizedName.toLowerCase();
                    if (seen.has(key)) {
                        duplicateCount++;
                        return;
                    }
                    seen.add(key);

                    roster.push({
                        name: sanitizedName,
                        alignment: parts[1] || 'Face',
                        status: parts[2] || 'Midcard',
                        championship: parts[3] || '',
                        wins: 0,
                        losses: 0,
                        momentum: 50,
                        power_ranking: 0,
                        power_ranking_score: 0
                    });
                }
            });

            this.recalculatePowerRankings(roster);
            this.saveRoster(this.currentBrand, roster);
            this.loadRoster(this.currentBrand);
            this.closeBulkImport();
            const suffix = (invalidCount || duplicateCount)
                ? ` (skipped ${invalidCount} invalid, ${duplicateCount} duplicates)`
                : '';
            this.showToast(`Imported ${roster.length} wrestlers to ${this.currentBrand}${suffix}`, 'success');
        };

        // Match record helper
        app.updateRecordByName = function (name, field) {
            const roster = this.getRoster();
            const nameLower = name.toLowerCase();
            const found = roster.find((w) => w.name.toLowerCase().includes(nameLower));
            if (found) {
                found[field] = (found[field] || 0) + 1;
                this.saveRoster(this.currentBrand, roster);
                this.renderRosterTable(roster);
            }
        };
    }

    window.applyRosterMixin = applyRosterMixin;
})();
