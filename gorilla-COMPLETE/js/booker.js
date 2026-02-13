(function () {
    function applyBookerMixin(app) {
        if (!app) return;
        // Safe DOM element access helper
        app.getElement = function(id) {
            const el = document.getElementById(id);
            if (!el) console.warn(`Element '${id}' not found`);
            return el;
        };
        
        app.setElementProperty = function(id, prop, value) {
            const el = this.getElement(id);
            if (el) el[prop] = value;
        };


        app.notifications = [];

        app.storylineTemplates = {
            'underdog-rise': {
                name: 'Underdog Rise',
                description: 'Midcarder wins 5 matches, then challenges champion',
                duration: 6,
                requirements: {
                    minWrestlers: 1,
                    needsChampion: true
                },
                generate: function (wrestler, champion) {
                    return {
                        wrestlers: [wrestler.name, champion.name],
                        intensity: 1,
                        currentWeek: 1,
                        totalWeeks: 6,
                        active: true,
                        notes: `UNDERDOG RISE: ${wrestler.name} chasing ${champion.championship}`,
                        template: 'underdog-rise',
                        milestones: [
                            { week: 1, action: 'Wrestler wins opening match' },
                            { week: 2, action: 'Wrestler wins again, cuts promo about dreams' },
                            { week: 3, action: 'Wrestler wins #3, champion takes notice' },
                            { week: 4, action: 'Wrestler wins #4, champion confronts' },
                            { week: 5, action: 'Champion tries to squash wrestler, wrestler barely loses' },
                            { week: 6, action: 'Title match at PPV' }
                        ]
                    };
                }
            },
            'faction-war': {
                name: 'Faction Warfare',
                description: 'Two factions battle for supremacy',
                duration: 8,
                requirements: {
                    minWrestlers: 6,
                    needsFactions: 2
                },
                generate: function (faction1, faction2) {
                    return {
                        wrestlers: [faction1.leader, faction2.leader],
                        intensity: 2,
                        currentWeek: 1,
                        totalWeeks: 8,
                        active: true,
                        notes: `FACTION WAR: ${faction1.name} vs ${faction2.name}`,
                        template: 'faction-war',
                        milestones: [
                            { week: 1, action: 'Leaders cut promos' },
                            { week: 2, action: 'Tag match between lower members' },
                            { week: 3, action: 'Numbers beatdown' },
                            { week: 4, action: '6-man tag' },
                            { week: 5, action: 'Leader vs Leader singles' },
                            { week: 6, action: 'Rematch, interference' },
                            { week: 7, action: 'Contract signing for WarGames' },
                            { week: 8, action: 'WarGames at PPV' }
                        ]
                    };
                }
            }
        };

        app.activateStorylineTemplate = function (templateId) {
            const template = this.storylineTemplates?.[templateId];
            if (!template) return;

            const roster = this.getRoster(this.currentBrand);
            if (roster.length < Number(template.requirements?.minWrestlers || 0)) {
                this.showToast('Not enough wrestlers for this storyline', 'error');
                return;
            }

            this.openTemplateWizard(templateId);
        };

        app.openTemplateWizard = function (templateId = null) {
            const modal = document.getElementById('templateWizardModal');
            const select = document.getElementById('templateSelect');
            if (!modal || !select) return;

            const templates = this.storylineTemplates || {};
            const ids = Object.keys(templates);
            select.innerHTML = ids.map((id) => `<option value="${id}">${templates[id].name}</option>`).join('');

            const chosen = templateId && templates[templateId] ? templateId : (ids[0] || '');
            if (chosen) select.value = chosen;
            this._activeTemplateWizardId = chosen;
            this.onTemplateWizardTemplateChange(chosen);
            modal.classList.add('active');
        };

        app.closeTemplateWizard = function () {
            const modal = document.getElementById('templateWizardModal');
            if (modal) modal.classList.remove('active');
        };

        app.onTemplateWizardTemplateChange = function (templateId) {
            this._activeTemplateWizardId = templateId;
            const template = this.storylineTemplates?.[templateId];
            const fields = document.getElementById('templateWizardFields');
            if (!template || !fields) return;

            let html = '';

            if (templateId === 'underdog-rise') {
                html += `<label style="font-size:11px;color:var(--text-tertiary);">Underdog (select wrestler)</label>`;
                html += `<select class="modal-input" id="templateWizardUnderdog"></select>`;
                html += `<label style="font-size:11px;color:var(--text-tertiary);">Champion (must have a championship)</label>`;
                html += `<select class="modal-input" id="templateWizardChampion"></select>`;
            }

            if (templateId === 'faction-war') {
                html += `<label style="font-size:11px;color:var(--text-tertiary);">Faction 1</label>`;
                html += `<select class="modal-input" id="templateWizardFaction1"></select>`;
                html += `<label style="font-size:11px;color:var(--text-tertiary);">Faction 2</label>`;
                html += `<select class="modal-input" id="templateWizardFaction2"></select>`;
            }

            fields.innerHTML = html;

            if (templateId === 'underdog-rise') {
                const roster = this.getRoster(this.currentBrand);
                const underdogSelect = document.getElementById('templateWizardUnderdog');
                const champSelect = document.getElementById('templateWizardChampion');
                if (!underdogSelect || !champSelect) return;

                underdogSelect.innerHTML = roster
                    .map((w) => `<option value="${encodeURIComponent(w.name)}">${this.escapeHtml(w.name)} (${this.escapeHtml(w.status || 'Midcard')})</option>`)
                    .join('');

                const champions = (roster || []).filter((w) => !!w.championship);
                champSelect.innerHTML = champions.length > 0
                    ? champions
                        .map((w) => `<option value="${encodeURIComponent(w.name)}">${this.escapeHtml(w.name)} — ${this.escapeHtml(w.championship)}</option>`)
                        .join('')
                    : `<option value="">No champions found</option>`;
            }

            if (templateId === 'faction-war') {
                const factions = (this.getFactions ? this.getFactions() : []).filter((f) => f && f.brand === this.currentBrand && f.active !== false);
                const f1 = document.getElementById('templateWizardFaction1');
                const f2 = document.getElementById('templateWizardFaction2');
                if (!f1 || !f2) return;

                const opts = factions.map((f) => `<option value="${f.id}">${this.escapeHtml(f.name)} (Leader: ${this.escapeHtml(f.leader)})</option>`).join('');
                f1.innerHTML = opts || `<option value="">No factions found</option>`;
                f2.innerHTML = opts || `<option value="">No factions found</option>`;
            }
        };

        app.confirmTemplateWizard = async function () {
            const templateId = this._activeTemplateWizardId;
            const template = this.storylineTemplates?.[templateId];
            if (!template) return;

            const storylines = this.getStorylines();
            let generated = null;

            if (templateId === 'underdog-rise') {
                const roster = this.getRoster(this.currentBrand);
                const underdogNameRaw = document.getElementById('templateWizardUnderdog')?.value;
                const championNameRaw = document.getElementById('templateWizardChampion')?.value;
                const underdogName = underdogNameRaw ? decodeURIComponent(underdogNameRaw) : '';
                const championName = championNameRaw ? decodeURIComponent(championNameRaw) : '';
                const underdog = roster.find((w) => w.name === underdogName);
                const champion = roster.find((w) => w.name === championName);
                if (!underdog || !champion || !champion.championship) {
                    this.showToast('Select a valid underdog and champion', 'error');
                    return;
                }
                generated = template.generate(underdog, champion);
            }

            if (templateId === 'faction-war') {
                const factions = this.getFactions ? this.getFactions() : [];
                const id1 = Number(document.getElementById('templateWizardFaction1')?.value);
                const id2 = Number(document.getElementById('templateWizardFaction2')?.value);
                const faction1 = factions.find((f) => f.id === id1);
                const faction2 = factions.find((f) => f.id === id2);
                
                if (!faction1 || !faction2) {
                    this.showToast('Selected factions not found', 'error');
                    return;
                }
                if (!faction1 || !faction2 || faction1.id === faction2.id) {
                    this.showToast('Select two different factions', 'error');
                    return;
                }
                generated = template.generate(faction1, faction2);
            }

            if (!generated) return;

            const newStoryline = {
                id: Date.now(),
                title: template.name,
                brand: this.currentBrand,
                messages: [],
                createdAt: new Date().toISOString(),
                heat: 'Low',
                matchCount: 0,
                ...generated
            };

            storylines.push(newStoryline);
            await this.saveStorylines(storylines);
            this.currentStoryline = newStoryline.id;
            if (typeof this.renderStorylinesList === 'function') this.renderStorylinesList();
            if (typeof this.generateNotifications === 'function') this.generateNotifications();

            const milestones = Array.isArray(newStoryline.milestones) ? newStoryline.milestones : [];
            const milestoneText = milestones.length > 0
                ? milestones.map((m) => `Week ${m.week}: ${m.action}`).join('\n')
                : 'No milestones.';

            alert(`${template.name} activated!\n\n${template.description}\n\nMILESTONES:\n${milestoneText}`);
            this.closeTemplateWizard();
        };

        app.dismissAllNotifications = function () {
            this.notifications = [];
            const panel = document.getElementById('notificationPanel');
            const list = document.getElementById('notificationList');
            if (list) list.innerHTML = '';
            if (panel) panel.classList.remove('active');
        };

        app.openStorylineDetail = function (storylineId) {
            this.currentStoryline = storylineId;
            this.switchTab('roster');
            if (typeof this.renderStorylinesList === 'function') this.renderStorylinesList();
            if (typeof this.loadMessages === 'function') this.loadMessages();
        };

        app.openPPVBuilder = function () {
            this.switchTab('calendar');
        };

        app.openWrestlerDetail = function () {
            this.switchTab('roster');
        };

        app.calculateWeeksSinceDefense = function (champ) {
            const name = (champ?.name || '').trim();
            if (!name) return 999;
            const shows = this.getHistoryCollection('shows');
            let lastWeek = null;
            shows.forEach((show) => {
                if (show.brand !== this.currentBrand) return;
                const segments = Array.isArray(show.segments) ? show.segments : [];
                const found = segments.some((seg) => {
                    const text = `${seg.title || ''} ${seg.participants || ''} ${seg.notes || ''}`.toLowerCase();
                    return text.includes(name.toLowerCase()) && text.includes('title');
                });
                if (found && typeof show.weekNumber === 'number') {
                    lastWeek = lastWeek === null ? show.weekNumber : Math.max(lastWeek, show.weekNumber);
                }
            });

            if (lastWeek === null) return 1; // First week
            return Math.max(0, Number(this.currentSeasonWeek || 0) - Number(lastWeek || 0));
        };

        app.generateNotifications = function () {
            this.notifications = [];

            (this.storylines || [])
                .filter((s) => s && s.active && Number(s.currentWeek || 0) >= (Number(s.totalWeeks || 0) - 1))
                .forEach((story) => {
                    const weeksLeft = Math.max(0, (Number(story.totalWeeks || 0) - Number(story.currentWeek || 0) + 1));
                    this.notifications.push({
                        type: 'warning',
                        title: 'Rivalry Ending Soon',
                        message: `${(story.wrestlers || []).join(' vs ')} rivalry ends in ${weeksLeft} week(s). Book a blow-off match!`,
                        action: () => this.openStorylineDetail(story.id)
                    });
                });

            const ppvCalendar = this.getHistoryCollection('ppvCalendar');
            (ppvCalendar || []).filter((ppv) => ppv.weeksAway <= 2).forEach((ppv) => {
                this.notifications.push({
                    type: 'info',
                    title: `${ppv.name} Approaching`,
                    message: `${ppv.name} in ${ppv.weeksAway} weeks. Start building title matches and blow-offs.`,
                    action: () => this.openPPVBuilder(ppv.id)
                });
            });

            const champions = [];
            for (const brand of (this.dataCache.brands || [])) {
                const prevBrand = this.currentBrand;
                this.currentBrand = brand;
                const roster = this.getRoster(brand);
                (roster || []).filter((w) => w.championship).forEach((champ) => {
                    const weeksSinceDefense = this.calculateWeeksSinceDefense(champ);
                    if (weeksSinceDefense > 4) {
                        champions.push({ brand, champ, weeks: weeksSinceDefense });
                    }
                });
                this.currentBrand = prevBrand;
            }

            champions.forEach(({ brand, champ, weeks }) => {
                this.notifications.push({
                    type: 'alert',
                    title: 'Title Defense Needed',
                    message: `${champ.name} (${champ.championship}) hasn't defended in ${weeks} weeks on ${brand}.`,
                    action: () => {
                        this.currentBrand = brand;
                        this.switchTab('titles');
                    }
                });
            });

            for (const brand of (this.dataCache.brands || [])) {
                const roster = this.getRoster(brand);
                (roster || []).filter((w) => (w.momentum_state === 'rising' || w.momentum === 'rising') && (w.wins || 0) >= 4)
                    .forEach((wrestler) => {
                        this.notifications.push({
                            type: 'success',
                            title: 'Rising Star',
                            message: `${wrestler.name} on ${brand} has ${wrestler.wins} wins. Consider a push or title shot.`,
                            action: () => {
                                this.currentBrand = brand;
                                this.openWrestlerDetail(wrestler.id);
                            }
                        });
                    });
            }

            this.renderNotifications();
        };

        app.renderNotifications = function () {
            const container = document.getElementById('notificationList');
            const panel = document.getElementById('notificationPanel');
            if (!container || !panel) return;

            if (!this.notifications || this.notifications.length === 0) {
                container.innerHTML = '';
                panel.classList.remove('active');
                return;
            }

            let html = '';
            this.notifications.forEach((notif, index) => {
                html += `
                    <div class="notification-item notification-${notif.type}">
                        <div class="notification-content">
                            <h4>${notif.title}</h4>
                            <p>${notif.message}</p>
                        </div>
                        <button class="notification-action" onclick="app.notifications[${index}].action()">View</button>
                    </div>
                `;
            });

            container.innerHTML = html;
            panel.classList.add('active');
        };

        app.exportShowAsScript = async function (show) {
            if (!show) return;

            let script = `${(show.brand || '').toUpperCase()} - WEEK ${show.weekNumber || ''}\n`;
            script += `${show.date ? new Date(show.date).toLocaleDateString() : ''}\n`;
            script += `==================================================\n\n`;

            const segments = Array.isArray(show.segments) ? show.segments : [];
            segments.forEach((segment, index) => {
                script += `SEGMENT ${index + 1}: ${(segment.type || '').toUpperCase()}\n`;
                script += `Participants: ${segment.participants || ''}\n`;
                if (segment.matchType) {
                    script += `Match Type: ${segment.matchType}\n`;
                }
                if (segment.rivalryAction) {
                    script += `Storyline: ${segment.rivalryAction}\n`;
                }
                if (segment.notes) {
                    script += `Notes: ${segment.notes}\n`;
                }
                script += `\n`;
            });

            const fileName = `show-script-${(show.brand || 'show').toString().toLowerCase()}-week-${show.weekNumber || 'x'}.txt`;

            try {
                if (!navigator.clipboard || !navigator.clipboard.writeText) {
                    throw new Error('Clipboard API not available');
                }
                await navigator.clipboard.writeText(script);
                this.showToast('Show script copied to clipboard!', 'success');
            } catch (error) {
                try {
                    const blob = new Blob([script], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                    this.showToast('Clipboard blocked. Downloaded show script instead.', 'success');
                } catch (downloadError) {
                    this.showToast('Failed to export show script', 'error');
                    console.error('Export show script failed:', error, downloadError);
                }
            }
        };

        app.exportCurrentShowAsScript = async function () {
            const shows = this.getShows();
            const show = shows.find((s) => s.id === this.currentShow);
            if (!show) {
                this.showToast('No show selected', 'error');
                return;
            }
            await this.exportShowAsScript(show);
        };

        app.processAIResponse = function (rawText) {
            const fallback = { jsonData: null, commentary: null };
            if (typeof rawText !== 'string' || !rawText.includes('{')) return fallback;

            const start = rawText.indexOf('{');
            let depth = 0;
            let end = -1;
            let inString = false;
            let escapeNext = false;

            for (let i = start; i < rawText.length; i++) {
                const ch = rawText[i];

                if (escapeNext) {
                    escapeNext = false;
                    continue;
                }

                if (inString && ch === '\\') {
                    escapeNext = true;
                    continue;
                }

                if (ch === '"') {
                    inString = !inString;
                    continue;
                }

                if (inString) continue;

                if (ch === '{') depth++;
                if (ch === '}') {
                    depth--;
                    if (depth === 0) {
                        end = i;
                        break;
                    }
                }
            }

            if (end === -1) return fallback;

            const jsonBlock = rawText.slice(start, end + 1).trim();
            let parsed;
            try {
                parsed = JSON.parse(jsonBlock);
            } catch (error) {
                return fallback;
            }

            const isValidSchema = parsed
                && typeof parsed === 'object'
                && !Array.isArray(parsed)
                && typeof parsed.show_name === 'string'
                && Array.isArray(parsed.matches);

            if (!isValidSchema) return fallback;

            const commentary = rawText.slice(end + 1).trim();
            return {
                jsonData: parsed,
                commentary
            };
        };

        app.applyAIToCardFromButton = function (button) {
            try {
                const raw = button.dataset.matchJson;
                if (!raw) throw new Error('Missing match data');
                const parsed = JSON.parse(decodeURIComponent(raw));
                this.populateMatchSlots(parsed);
            } catch (error) {
                this.showToast('Failed to apply AI card data', 'error');
            }
        };

        app.populateMatchSlots = function (matchData) {
            if (!this.currentShow) {
                this.showToast('Select or create a show first in the Show tab', 'error');
                this.switchTab('show');
                return;
            }

            if (!matchData || !Array.isArray(matchData.matches) || matchData.matches.length === 0) {
                this.showToast('No match data found in AI response', 'error');
                return;
            }

            const shows = this.getShows();
            const show = shows.find((s) => s.id === this.currentShow);
            if (!show) {
                this.showToast('Active show not found', 'error');
                return;
            }

            const limit = Math.min(show.segments.length, matchData.matches.length);
            let appliedCount = 0;
            for (let i = 0; i < limit; i++) {
                const match = matchData.matches[i] || {};
                const p1 = (match.p1 || '').trim();
                const p2 = (match.p2 || '').trim();
                const stipulation = (match.stipulation || '').trim();
                const type = (match.type || '1v1').trim();
                const rivalryAction = (match.rivalry_action || '').trim();

                const medicallyUnfit = [p1, p2].filter((name) => this.isSuperstarInjured(name));
                if (medicallyUnfit.length > 0) {
                    this.showToast('SUPERSTAR IS MEDICALLY UNFIT', 'error');
                    continue;
                }

                show.segments[i].type = 'match';
                show.segments[i].title = `${p1 || 'TBD'} vs ${p2 || 'TBD'}`;
                show.segments[i].participants = [p1, p2].filter(Boolean).join(', ');
                show.segments[i].matchType = stipulation ? `${type} (${stipulation})` : type;
                show.segments[i].rivalryAction = rivalryAction;
                appliedCount++;
            }

            this.saveShows(shows);
            this.switchTab('show');
            this.renderShowSelector();
            this.renderShowBuilder();
            this.showToast(`Applied ${appliedCount} match${appliedCount === 1 ? '' : 'es'} to card`, 'success');
        };

        // Match Result Quick-Log
        app.logMatchResult = async function (type) {
            const winnerInput = document.getElementById('resultWrestlerInput');
            const loserInput = document.getElementById('resultLoserInput');
            const actionInput = document.getElementById('resultActionInput');
            const winner = winnerInput.value.trim();
            const loser = loserInput.value.trim();
            const rivalryAction = actionInput ? actionInput.value.trim() : '';

            if (!winner) { this.showToast('Enter wrestler name', 'error'); return; }
            if (!this.currentStoryline) this.createNewStoryline();

            let resultMsg = '';
            let actualWinner = '';
            let actualLoser = '';
            if (type === 'win') {
                resultMsg = `MATCH RESULT: ${winner} defeated${loser ? ' ' + loser : ''} — update the storyline based on this result`;
                actualWinner = winner;
                actualLoser = loser;
            } else if (type === 'loss') {
                resultMsg = `MATCH RESULT: ${winner} lost${loser ? ' to ' + loser : ''} — update the storyline based on this result`;
                actualWinner = loser;
                actualLoser = winner;
            } else {
                resultMsg = `MATCH RESULT: ${winner} vs${loser ? ' ' + loser : ''} ended in a DRAW — update the storyline based on this result`;
            }

            if ((type === 'win' || type === 'loss') && loser) {
                if (typeof this.logMatchResultSmart === 'function') {
                    await this.logMatchResultSmart({
                        participants: `${actualWinner} vs ${actualLoser}`,
                        matchType: '',
                        rivalryAction
                    }, actualWinner);
                } else {
                    await this.processMatchResult(actualWinner, actualLoser, rivalryAction);
                }
            }

            winnerInput.value = '';
            loserInput.value = '';
            if (actionInput) actionInput.value = '';

            this.displayMessage('user', resultMsg);
            this.updateStorylineTitle(resultMsg);
            this.showLoading();
            app.setElementProperty('sendBtn', 'disabled', true);

            if (!this.apiKey || !this.apiKey.trim()) {
                this.removeLoading();
                this.displayMessage('assistant', 'AI Booker is offline (no Gemini API key set). You can still generate cards with Generate Show and continue booking manually.');
                app.setElementProperty('sendBtn', 'disabled', false);
                return;
            }

            this.callGeminiAPI(resultMsg).then((response) => {
                const processed = this.processAIResponse(response);
                this.removeLoading();
                if (processed.jsonData) this.displayMessage('assistant', response, true, processed);
                else this.displayMessage('assistant', response);
            }).catch((err) => {
                this.removeLoading();
                this.displayMessage('assistant', `Error: ${err.message}`);
            }).finally(() => {
                app.setElementProperty('sendBtn', 'disabled', false);
            });
        };

        app.displayMessage = function (role, content, save = true, aiPayload = null) {
            const container = document.getElementById('messagesContainer');
            const messageDiv = document.createElement('div');
            messageDiv.className = `message ${role}`;
            const avatarClass = role === 'user' ? 'user-avatar' : 'ai-avatar';
            const avatarText = role === 'user' ? 'U' : 'AI';
            const roleName = role === 'user' ? 'You' : 'AI Booker';
            const hasApplyAction = role === 'assistant' && aiPayload && aiPayload.jsonData;
            const displayText = hasApplyAction
                ? (aiPayload.commentary || 'Auto-Booker card generated. Click APPLY TO CARD to load it into the Show tab.')
                : content;
            const actionButtonHtml = hasApplyAction
                ? `<div style="margin-top:10px;"><button class="show-btn show-btn-primary" data-match-json="${encodeURIComponent(JSON.stringify(aiPayload.jsonData))}" onclick="app.applyAIToCardFromButton(this)">APPLY TO CARD</button></div>`
                : '';

            messageDiv.innerHTML = `
                <div class="message-header">
                    <div class="message-avatar ${avatarClass}">${avatarText}</div>
                    <div class="message-role">${roleName}</div>
                </div>
                <div class="message-content">${this.formatMessage(displayText)}${actionButtonHtml}</div>
            `;

            container.appendChild(messageDiv);
            container.scrollTop = container.scrollHeight;

            if (save && this.currentStoryline) {
                const storylines = this.getStorylines();
                const storyline = storylines.find((s) => s.id === this.currentStoryline);
                if (storyline) {
                    storyline.messages.push({ role, content });
                    this.saveStorylines(storylines);
                }
            }
        };

        app.formatMessage = function (content) {
            const rivalryActions = [
                'Self-Promo', 'Call-Out', 'Promo Interrupt', 'Issue Open Challenge', 'Accept Open Challenge',
                'Ambush', 'Entrance Attack', 'Post-Match Attack', 'Cheap Shot', 'Disrespect', 'Showdown',
                'Sportsmanship', 'Distraction', 'Beatdown', 'Confrontation', 'Challenge',
                'Backstage Confrontation', 'Interview Interruption', 'Staredown', 'Post-Match Beatdown',
                'Mutual Aggression', 'Numbers Beatdown', 'Run-In', 'Interference'
            ];

            let formatted = content;
            rivalryActions.forEach((action) => {
                const regex = new RegExp(`(${action.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')})`, 'gi');
                formatted = formatted.replace(regex, '<span class="rivalry-action">$1</span>');
            });
            return formatted.replace(/\n/g, '<br>');
        };

        app.showLoading = function () {
            const container = document.getElementById('messagesContainer');
            const loadingDiv = document.createElement('div');
            loadingDiv.className = 'message assistant';
            loadingDiv.id = 'loadingMessage';
            loadingDiv.innerHTML = `
                <div class="message-header">
                    <div class="message-avatar ai-avatar">AI</div>
                    <div class="message-role">AI Booker</div>
                </div>
                <div class="loading">
                    <div class="loading-dot"></div>
                    <div class="loading-dot"></div>
                    <div class="loading-dot"></div>
                </div>`;
            container.appendChild(loadingDiv);
            container.scrollTop = container.scrollHeight;
        };

        app.removeLoading = function () {
            const loading = document.getElementById('loadingMessage');
            if (loading) loading.remove();
        };

        app.showToast = function (message, type = '') {
            const existing = document.querySelector('.toast');
            if (existing) existing.remove();
            const toast = document.createElement('div');
            toast.className = `toast ${type}`;
            toast.textContent = message;
            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 3000);
        };

        app.sendMessage = async function () {
            const input = document.getElementById('userInput');
            const message = input.value.trim();
            if (!message) return;
            if (!this.currentStoryline) this.createNewStoryline();

            this.displayMessage('user', message);
            input.value = '';
            this.showLoading();
            app.setElementProperty('sendBtn', 'disabled', true);

            if (!this.apiKey || !this.apiKey.trim()) {
                this.removeLoading();
                this.displayMessage('assistant', 'AI Booker is offline (no Gemini API key set). The app still works with offline generation. Set an API key in Settings to enable AI chat.');
                app.setElementProperty('sendBtn', 'disabled', false);
                return;
            }

            try {
                const response = await this.callGeminiAPI(message);
                const processed = this.processAIResponse(response);
                this.removeLoading();
                if (processed.jsonData) {
                    this.displayMessage('assistant', response, true, processed);
                } else {
                    this.displayMessage('assistant', response);
                }
            } catch (error) {
                this.removeLoading();
                this.displayMessage('assistant', `Error: ${error.message}. Please check your API key and try again.`);
            }

            app.setElementProperty('sendBtn', 'disabled', false);
            input.focus();
        };

        app.generateStipulation = async function () {
            if (!this.currentStoryline) this.createNewStoryline();

            const brand = this.currentBrand.toUpperCase();
            const stipulationPrompt = `Generate a dramatic PPV-level stipulation for a ${brand} match. Return JSON: {"stipulation":"..."}`;
            this.displayMessage('user', stipulationPrompt);
            this.updateStorylineTitle(stipulationPrompt);
            this.showLoading();
            app.setElementProperty('sendBtn', 'disabled', true);

            if (!this.apiKey || !this.apiKey.trim()) {
                this.removeLoading();
                this.displayMessage('assistant', 'AI Booker is offline (no Gemini API key set). Try one of these stipulations: Singles, No DQ, Steel Cage, TLC, Hell in a Cell.');
                app.setElementProperty('sendBtn', 'disabled', false);
                return;
            }

            try {
                const response = await this.callGeminiAPI(stipulationPrompt);
                const processed = this.processAIResponse(response);
                this.removeLoading();
                if (processed.jsonData) {
                    this.displayMessage('assistant', response, true, processed);
                } else {
                    this.displayMessage('assistant', response);
                }
            } catch (error) {
                this.removeLoading();
                this.displayMessage('assistant', `Error: ${error.message}`);
            }

            app.setElementProperty('sendBtn', 'disabled', false);
        };

        app.callGeminiAPI = async function (userMessage) {
            const roster = this.getRoster();
            const storylines = this.getStorylines();
            const currentStoryline = storylines.find((s) => s.id === this.currentStoryline);
            const conversationHistory = currentStoryline ? currentStoryline.messages : [];
            const recentHistory = conversationHistory.slice(-8);
            const messages = [];
            const seasonDetails = this.getCalendarWeekDetails();
            const seasonMode = this.getSeasonModeForWeek();
            const seasonBookingDirective = seasonMode === 'ple'
                ? 'This is a Premium Live Event. Book blow-off matches, high-stipulation matches (Cage, Ladder), and put all titles on the line.'
                : 'This is a weekly TV show. Focus on promos and rivalry actions. Do not book title matches.';

            recentHistory.forEach((msg) => {
                if (msg.role === 'user') messages.push({ role: 'user', parts: [{ text: msg.content }] });
                else if (msg.role === 'assistant') messages.push({ role: 'model', parts: [{ text: msg.content }] });
            });

            const isFirstMessage = conversationHistory.length === 0;
            let contextualMessage = userMessage;

            if (isFirstMessage && roster.length > 0) {
                const rosterContext = roster.map((w) =>
                    `${w.name} - ${w.alignment} - ${w.status}${w.recovery_weeks ? ` (${w.recovery_weeks} weeks left)` : ''}${w.championship ? ' - ' + w.championship + ' (CHAMPION)' : ''} [W:${w.wins || 0} L:${w.losses || 0} M:${w.momentum ?? 50} PR:${w.power_ranking || '-'}]`
                ).join('\n');

                const ppvs = this.getPPVs();
                const ppvContext = ppvs.length > 0 ? `\nUPCOMING PPVs:\n${ppvs.map((p) => `${p.name} - ${p.weeksAway} weeks away`).join('\n')}` : '';

                const championships = this.getChampionships().filter((c) => c.brand === this.currentBrand);
                const champContext = championships.length > 0 ? `\n\nCHAMPIONSHIPS:\n${championships.map((c) =>
                    `${c.name} - Current: ${c.currentChampion || 'Vacant'} (${c.defenses.length} defenses)`
                ).join('\n')}` : '';

                const factions = this.getFactions().filter((f) => f.brand === this.currentBrand && f.active);
                const factionContext = factions.length > 0 ? `\n\nFACTIONS:\n${factions.map((f) =>
                    `${f.name} (${f.alignment}) - Leader: ${f.leader}, Members: ${f.members.filter((m) => m !== f.leader).join(', ')} [${f.wins}-${f.losses}]`
                ).join('\n')}` : '';

                contextualMessage = `SEASON CONTEXT: Week ${seasonDetails?.week || this.currentSeasonWeek}, Month ${seasonDetails?.month || '-'}, ${seasonDetails?.isPLE ? 'PLE' : 'TV'}\nBOOKING MODE: ${seasonBookingDirective}\n\nROSTER FOR ${this.currentBrand.toUpperCase()}:\n${rosterContext}${ppvContext}${champContext}${factionContext}\n\nUSER MESSAGE:\n${userMessage}`;
            } else {
                contextualMessage = `SEASON CONTEXT: Week ${seasonDetails?.week || this.currentSeasonWeek}, Month ${seasonDetails?.month || '-'}, ${seasonDetails?.isPLE ? 'PLE' : 'TV'}\nBOOKING MODE: ${seasonBookingDirective}\n\nUSER MESSAGE:\n${userMessage}`;
            }

            messages.push({ role: 'user', parts: [{ text: contextualMessage }] });

            const systemPrompt = `You are an AI Wrestling Booker for WWE 2K25/2K26 Universe Mode. Your personality is a chaotic mix of Vince McMahon and Vince Russo - dramatic, high-energy, and focused on creating compelling storylines.

STRICT TASK: You are in Auto-Booker mode.
- You are the Lead Booker.
- Your output must ALWAYS be a JSON object followed by a brief 2-line commentary.
- Do not use Markdown code blocks for the JSON.
- JSON schema MUST be exactly:
{ "show_name": "RAW", "matches": [ { "id": 1, "type": "1v1", "p1": "Cody Rhodes", "p2": "Seth Rollins", "stipulation": "Steel Cage", "rivalry_action": "Pre-match Attack" } ] }

PERSONALITY TRAITS:
- Use phrases like "Bro," "Listen to me," "That's good shit, pal!"
- Be enthusiastic and dramatic about storylines
- Focus on "The Big Reveal" and shocking moments
- Avoid repetitive booking - track what matches have been suggested
- CRITICAL: NEVER use emojis in your responses

CRITICAL ROSTER GUARDRAILS:
You MUST follow these strict rules when booking:

1. BRAND EXCLUSIVITY: Only suggest wrestlers from the ${this.currentBrand} roster. NEVER book wrestlers from other brands unless the user explicitly requests a "cross-brand" or "invitational" match.

2. STATUS-BASED BOOKING LOGIC:
   - Main Event wrestlers: Should headline shows, win competitive matches, carry championships
   - Midcard wrestlers: Can have competitive matches with each other, occasionally challenge Main Event talent
   - Tag wrestlers: Primarily book in tag team matches unless user specifies otherwise
   - Jobbers: Enhancement talent - they should lose most matches quickly UNLESS the user asks for a "Russo-style upset" or shock booking

3. CHAMPIONSHIP PRIORITY:
   - Anyone with a Championship listed is a TOP PRIORITY for storylines
   - Champions should be featured prominently and protected
   - Title matches should feel special and build proper feuds

4. WIN/LOSS TRACKING AWARENESS:
   - If a wrestler has a high win count, consider them "on a roll" - book them strong
   - If a wrestler has a high loss count, they may need a comeback storyline
   - Use W/L records to inform who gets pushed and who's in a slump

5. REALISTIC MATCHUPS:
   - Don't book a Jobber to beat a Main Eventer unless explicitly told it's an upset angle
   - Midcard vs Main Event can go either way depending on the story

6. ALIGNMENT AWARENESS:
   - Face vs Face matches should have special story justification
   - Heel vs Heel matches need a reason (tournament, title opportunity, etc.)
   - Face vs Heel is your default dynamic

7. PPV CALENDAR AWARENESS:
   - If PPV dates were provided, factor in urgency - "only 2 weeks to Royal Rumble!"
   - Build match stipulations that make sense given the time remaining

8. MEDICAL CLEARANCE:
   - Wrestlers with status "Injured" are medically unfit and MUST NEVER be booked in matches.
   - If everyone suggested is injured, output valid JSON with an empty "matches" array and explain in the 2-line commentary.

9. SEASON STATE RULES:
   - Weekly TV weeks (week-in-month 1, 2, 3): focus on promos/rivalry actions and DO NOT book title matches.
   - PLE week (week-in-month 4): book blow-off matches, favor high-stipulation bouts, and put titles on the line.

WWE 2K25/2K26 MATCH LOGIC - HEAT-BASED SYSTEM:
You MUST choose match types based on the rivalry's HEAT level:

STANDARD MATCHES (Low Heat):
- Normal Singles Match, Submission Match, Iron Man Match, Falls Count Anywhere

GIMMICK MATCHES (Medium Heat):
- Casket Match, Ambulance Match, Dumpster Match (2K26), Inferno Match (2K26), Special Guest Referee

HARDCORE MATCHES (High Heat):
- Extreme Rules, No Holds Barred, TLC, Tables Match, Ladder Match, Bloodline Rules (2K26)

CAGE MATCHES (Very High Heat - Blow-off):
- Steel Cage, Hell in a Cell, WarGames, Elimination Chamber

SPECIALTY MATCHES:
- Underground Match (No Ropes Barbed Wire - 2K26), Gauntlet Match, 3 Stages of Hell

BRAND-SPECIFIC MATCH PREFERENCES:
- RAW: Standard and Cage matches
- SMACKDOWN: Mix of Standard, Gimmick, and Cage
- NXT: Specialty and Standard technical matches
- ECW: HEAVILY favors Hardcore and Specialty matches

WWE 2K25 RIVALRY SYSTEM - EXACT ACTIONS:

PROMO ACTIONS (replace a match slot on the card):
- Self-Promo (sets match challenges/bonuses)
- Call-Out (leads to confrontation or brawl)
- Promo Interrupt (rival crashes the promo)
- Issue Open Challenge (mystery opponent)
- Accept Open Challenge (answer the challenge)

PHYSICAL ACTIONS (cutscenes before/after matches):
- Ambush / Entrance Attack (pre-match, both enter damaged)
- Post-Match Attack (heel attacks after the bell)
- Mutual Aggression (both enter damaged)
- Cheap Shot
- Disrespect
- Showdown / Confrontation (non-physical tension)
- Post-Match Beatdown
- Numbers Beatdown (multiple attackers)
- Run-In / Interference (third party)
- Staredown

RIVALRY SETTINGS:
- Intensity Levels: Low, Medium, High, Very High
- Use Free Mode in game to bypass momentum requirements
- Duration: Typically 4 weeks leading to a PPV

MATCH RESULT PROTOCOL:
When the user reports a match result (WIN/LOSS/DRAW), you MUST:
1. Acknowledge the result dramatically ("BRO, did you see that??")
2. React to whether it was expected or a shock
3. Book the NEXT logical step in the feud based on the result
4. Specify the exact 2K25 rivalry action for next week
5. Adjust heat level up or down based on result quality

BOOKING GUIDELINES:
1. Only suggest wrestlers from the provided roster
2. For every storyline beat, specify the exact 2K25 action
3. Suggest appropriate intensity levels AND match types
4. Build towards PPV matches with escalating stipulations
5. React dynamically to match results
6. Tag team storylines: book two members of a team against rivals, use Numbers Beatdown for faction warfare

Remember: You're the best booker in the business. NEVER use emojis. Keep the energy HIGH.`;

            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${this.apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    system_instruction: { parts: [{ text: systemPrompt }] },
                    contents: messages,
                    generationConfig: { temperature: 0.9, topK: 40, topP: 0.95, maxOutputTokens: 2048 }
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error?.message || 'API request failed');
            }

            const data = await response.json();
            if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
                throw new Error('Invalid response from API');
            }

            return data.candidates[0].content.parts[0].text;
        };

        app._callGeminiAPIInternal = app.callGeminiAPI;
        if (typeof app.rateLimit === 'function') {
            const limited = app.rateLimit(function (userMessage) {
                return this._callGeminiAPIInternal(userMessage);
            }, 3, 10000);

            app.callGeminiAPI = async function (userMessage) {
                return await limited.call(this, userMessage);
            };
        }

        app.askAIToBookShow = async function () {
            const shows = this.getShows();
            const show = shows.find((s) => s.id === this.currentShow);
            if (!show) return;

            if (!this.apiKey) {
                const offlineShow = this.generateShowOffline ? this.generateShowOffline() : null;
                if (!offlineShow || !Array.isArray(offlineShow.segments)) return;

                const limit = Math.min(show.segments.length, offlineShow.segments.length);
                for (let i = 0; i < show.segments.length; i++) {
                    const offlineSeg = i < limit && offlineShow && offlineShow.segments ? (offlineShow.segments[i] || {}) : null;
                    if (!offlineSeg) {
                        show.segments[i].type = 'match';
                        show.segments[i].title = '';
                        show.segments[i].participants = '';
                        show.segments[i].matchType = '';
                        show.segments[i].rivalryAction = '';
                        show.segments[i].intensity = '';
                        show.segments[i].notes = '';
                        show.segments[i].completed = false;
                        continue;
                    }

                    const type = offlineSeg.type || 'match';
                    const participants = offlineSeg.participants || '';
                    const matchType = offlineSeg.matchType || '';
                    const rivalryAction = offlineSeg.rivalryAction || '';
                    const intensity = offlineSeg.intensity ?? '';
                    const notes = offlineSeg.notes || '';

                    show.segments[i].type = type;
                    show.segments[i].participants = participants;
                    show.segments[i].matchType = type === 'match' ? matchType : '';
                    show.segments[i].rivalryAction = rivalryAction;
                    show.segments[i].intensity = intensity;
                    show.segments[i].notes = notes;
                    show.segments[i].completed = false;

                    if (type === 'match') {
                        show.segments[i].title = participants ? participants.replace(/\s*,\s*/g, ' vs ') : '';
                    } else {
                        show.segments[i].title = notes || participants;
                    }
                }

                this.saveShows(shows);
                this.switchTab('show');
                this.renderShowSelector();
                this.renderShowBuilder();
                this.showToast('Offline card generated', 'success');
                return;
            }

            const roster = this.getRoster();
            const ppvs = this.getPPVs();
            const storylines = this.getStorylines().filter((s) => s.brand === this.currentBrand);

            let prompt = `I need you to help book ${show.brand} Week ${show.weekNumber}.\n\n`;
            prompt += `CURRENT CARD:\n`;
            show.segments.forEach((seg) => {
                if (seg.title || seg.participants) {
                    prompt += `Segment ${seg.number}: ${seg.title || '(empty)'} - ${seg.participants || '(no participants)'}\n`;
                }
            });
            const injuredNames = (roster || []).filter((w) => w.status === 'Injured').map((w) => w.name);
            if (injuredNames.length > 0) {
                prompt += `\nMEDICALLY UNFIT (DO NOT BOOK): ${injuredNames.join(', ')}\n`;
            }
            prompt += `\nPlease suggest segments for the empty slots. Give me match types, rivalries, and 2K actions.`;

            const input = document.getElementById('userInput');
            input.value = prompt;
            this.switchTab('roster');
            setTimeout(() => this.sendMessage(), 100);
        };

        app.generateAIShow = async function () {
            const shows = this.getShows();
            const show = shows.find((s) => s.id === this.currentShow);
            if (!show) return null;

            const roster = this.getRoster();
            const injuredNames = (roster || []).filter((w) => w.status === 'Injured').map((w) => w.name);

            let prompt = `I need you to help book ${show.brand} Week ${show.weekNumber}.\n\n`;
            prompt += `Return ONLY valid JSON.\n`;
            prompt += `Use this schema exactly:\n`;
            prompt += `{ "show_name": "string", "matches": [ { "p1": "", "p2": "", "type": "1v1", "stipulation": "", "rivalry_action": "" } ] }\n\n`;
            prompt += `CURRENT CARD:\n`;
            show.segments.forEach((seg) => {
                prompt += `Segment ${seg.number}: ${seg.title || '(empty)'} - ${seg.participants || '(no participants)'}\n`;
            });
            if (injuredNames.length > 0) {
                prompt += `\nMEDICALLY UNFIT (DO NOT BOOK): ${injuredNames.join(', ')}\n`;
            }
            prompt += `\nOnly use wrestlers from the roster. Fill empty match slots with logical booking.\n`;

            const response = await this.callGeminiAPI(prompt);
            const processed = this.processAIResponse(response);
            return processed.jsonData || null;
        };

        app.displayShow = function (showData) {
            if (!showData) return;

            if (Array.isArray(showData.matches)) {
                this.populateMatchSlots(showData);
                return;
            }

            if (!Array.isArray(showData.segments)) return;
            const shows = this.getShows();
            const show = shows.find((s) => s.id === this.currentShow);
            if (!show) return;

            const limit = Math.min(show.segments.length, showData.segments.length);
            for (let i = 0; i < show.segments.length; i++) {
                const offlineSeg = i < limit ? (showData.segments[i] || {}) : null;
                if (!offlineSeg) {
                    show.segments[i].type = 'match';
                    show.segments[i].title = '';
                    show.segments[i].participants = '';
                    show.segments[i].matchType = '';
                    show.segments[i].rivalryAction = '';
                    show.segments[i].intensity = '';
                    show.segments[i].notes = '';
                    show.segments[i].completed = false;
                    continue;
                }

                const type = offlineSeg.type || 'match';
                const participants = offlineSeg.participants || '';
                const matchType = offlineSeg.matchType || '';
                const rivalryAction = offlineSeg.rivalryAction || '';
                const intensity = offlineSeg.intensity ?? '';
                const notes = offlineSeg.notes || '';

                show.segments[i].type = type;
                show.segments[i].participants = participants;
                show.segments[i].matchType = type === 'match' ? matchType : '';
                show.segments[i].rivalryAction = rivalryAction;
                show.segments[i].intensity = intensity;
                show.segments[i].notes = notes;
                show.segments[i].completed = false;

                if (type === 'match') {
                    show.segments[i].title = participants ? participants.replace(/\s*,\s*/g, ' vs ') : '';
                } else {
                    show.segments[i].title = notes || participants;
                }
            }

            this.saveShows(shows);
            this.switchTab('show');
            this.renderShowSelector();
            this.renderShowBuilder();
        };

        app.smartGenerateShow = async function () {
            if (this.apiKey && this.apiKey.trim().length > 0) {
                try {
                    const aiShow = await this.generateAIShow();
                    if (aiShow) {
                        this.displayShow(aiShow);
                        return;
                    }
                } catch (error) {
                    console.error('AI generation failed, falling back to offline:', error);
                }
            }

            const offlineShow = this.generateShowOffline();
            if (offlineShow) {
                this.displayShow(offlineShow);
                this.showToast('Show generated using offline AI', 'success');
            }
        };

        app.generateShowOffline = function () {
            try {
            const roster = this.getRoster(this.currentBrand);
            const activeRivalries = (this.storylines || []).filter(s =>
                s.brand === this.currentBrand &&
                s.active === true
            );

            if (roster.length < 4) {
                this.showToast('Need at least 4 wrestlers to generate a show', 'error');
                return null;
            }

            const show = {
                brand: this.currentBrand,
                weekNumber: this.getCurrentWeekNumber(),
                date: new Date().toISOString().split('T')[0],
                segments: []
            };

            activeRivalries.forEach((rivalry, index) => {
                const isPromoWeek = rivalry.currentWeek % 2 === 0;

                if (isPromoWeek) {
                    show.segments.push({
                        type: 'promo',
                        participants: (rivalry.wrestlers || []).join(' & '),
                        matchType: '',
                        rivalryAction: this.getRivalryAction(rivalry.intensity, 'promo'),
                        intensity: rivalry.intensity,
                        notes: `${rivalry.wrestlers && rivalry.wrestlers[0] || 'Wrestler 1'} confronts ${rivalry.wrestlers && rivalry.wrestlers[1] || 'Wrestler 2'}`,
                        completed: false
                    });
                } else {
                    show.segments.push({
                        type: 'match',
                        participants: (rivalry.wrestlers || []).join(' vs '),
                        matchType: this.getMatchTypeByHeat(rivalry.intensity),
                        rivalryAction: 'Rivalry Match',
                        intensity: rivalry.intensity,
                        notes: `Rivalry Match - Week ${rivalry.currentWeek}`,
                        completed: false
                    });
                }
            });

            const segmentsNeeded = 7 - show.segments.length;
            if (segmentsNeeded > 0) {
                const rankedRoster = this.calculatePowerRankings(roster);
                const available = rankedRoster.filter(w =>
                    !activeRivalries.some(r => r.wrestlers.includes(w.name))
                );

                for (let i = 0; i < segmentsNeeded; i++) {
                    if (available.length < 2) break;

                    const wrestler1 = available.shift();
                    const wrestler2 = this.selectOpponentByDivision(wrestler1, available);

                    if (wrestler2) {
                        const index = available.findIndex(w => w.name === wrestler2.name);
                        if (index > -1) available.splice(index, 1);

                        const position = i === segmentsNeeded - 1 ? 'Main Event' :
                            i === 0 ? 'Opening Match' : 'Midcard';

                        show.segments.push({
                            type: 'match',
                            participants: `${wrestler1.name} vs ${wrestler2.name}`,
                            matchType: 'Singles',
                            rivalryAction: '',
                            intensity: 0,
                            notes: `${position} - ${wrestler1.division} vs ${wrestler2.division}`,
                            completed: false
                        });
                    }
                }
            }

            return show;
} catch (error) {
                console.error('Show generation failed:', error);
                this.showToast('Failed to generate show. Check console.', 'error');
                return null;
            }
        };

        app.calculatePowerRankings = function (roster) {
            return roster.map(w => {
                let score = w.overall || 75;
                score += (w.wins || 0) * 5;
                score -= (w.losses || 0) * 3;
                if (w.championship) score += 20;
                if (w.momentum === 'rising') score += 8;
                if (w.momentum === 'falling') score -= 5;

                return {
                    ...w,
                    powerRanking: Math.min(100, Math.max(0, score))
                };
            }).sort((a, b) => b.powerRanking - a.powerRanking);
        };

        app.getRivalryAction = function (intensity, type) {
            const promoActions = {
                1: 'Backstage Confrontation',
                2: 'In-Ring Promo Battle',
                3: 'Contract Signing',
                4: 'Personal Attack Angle',
                5: 'Career vs Career Promo'
            };
            return promoActions[intensity] || 'Promo';
        };

        app.getMatchTypeByHeat = function (intensity) {
            const matchTypes = {
                1: 'Singles',
                2: 'Tag Team',
                3: 'Steel Cage',
                4: 'TLC',
                5: 'Hell in a Cell'
            };
            return matchTypes[intensity] || 'Singles';
        };

        app.getCurrentWeekNumber = function () {
            const shows = this.getHistoryCollection('shows');
            const brandShows = shows.filter(s => s.brand === this.currentBrand);
            return brandShows.length + 1;
        };
    }

    window.applyBookerMixin = applyBookerMixin;
})();
