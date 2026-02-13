(function () {
    function applyCalendarMixin(app) {
        if (!app) return;

        app.calculateWeeksSinceLastMatch = function (wrestler, currentWeek = this.currentSeasonWeek) {
            const name = (wrestler?.name || '').trim();
            if (!name) return 999;

            const shows = this.getHistoryCollection('shows');
            let lastWeek = null;
            shows.forEach((show) => {
                if (show.brand !== this.currentBrand) return;
                const segments = Array.isArray(show.segments) ? show.segments : [];
                const found = segments.some((seg) => {
                    const text = `${seg.title || ''} ${seg.participants || ''}`.toLowerCase();
                    return text.includes(name.toLowerCase());
                });
                if (found) {
                    if (typeof show.weekNumber === 'number') {
                        lastWeek = lastWeek === null ? show.weekNumber : Math.max(lastWeek, show.weekNumber);
                    }
                }
            });

            if (lastWeek === null) return 999;
            return Math.max(0, Number(currentWeek || 0) - Number(lastWeek || 0));
        };

        app.renderAll = function () {
            if (typeof this.loadBrands === 'function') this.loadBrands();
            if (typeof this.loadRoster === 'function') this.loadRoster(this.currentBrand);
            if (typeof this.renderPPVCalendar === 'function') this.renderPPVCalendar();
            if (typeof this.renderShowSelector === 'function') this.renderShowSelector();
            if (typeof this.renderStorylinesList === 'function') this.renderStorylinesList();
            if (typeof this.updateSeasonHeader === 'function') this.updateSeasonHeader();
            if (typeof this.renderCalendar === 'function') this.renderCalendar();
        };

        app.showWeekAdvanceSummary = function (shows, ppvCalendar) {
            const upcomingPPV = (ppvCalendar || []).find(ppv => ppv.weeksAway <= 2);

            let summary = `WEEK ADVANCED\n\nGenerated ${shows.length} shows across all brands.\n\n`;

            if (upcomingPPV) {
                summary += `⚠️ ${upcomingPPV.name} in ${upcomingPPV.weeksAway} weeks!\n\n`;
            }

            shows.forEach((show) => {
                const segments = Array.isArray(show.segments) ? show.segments : [];
                const rivalryCount = segments.filter(s => s.rivalryAction).length;
                summary += `${(show.brand || '').toUpperCase()}: ${segments.length} segments (${rivalryCount} rivalry-driven)\n`;
            });

            alert(summary);
        };

        app.autoAdvanceWeek = async function (skipConfirm = false) {
            if (!skipConfirm) {
                if (!confirm('Advance to next week? This will update all rivalries and generate shows.')) {
                    return;
                }
            }

            await this.runMedicalCheck();

            this.currentSeasonWeek = this.clamp(this.currentSeasonWeek + 1, 1, 52);
            await this.setSetting('season_current_week', this.currentSeasonWeek);

            const ppvCalendar = this.getHistoryCollection('ppvCalendar');
            ppvCalendar.forEach((ppv) => {
                if (ppv.weeksAway > 0) ppv.weeksAway--;
            });
            await this.saveHistoryCollection('ppvCalendar', ppvCalendar);

            const updatedStorylines = (this.storylines || []).map((story) => {
                if (story && story.active) {
                    story.currentWeek = Number(story.currentWeek || 0) + 1;

                    if (story.totalWeeks && story.currentWeek > story.totalWeeks) {
                        story.active = false;
                        story.notes = (story.notes || '') + ' [Concluded]';
                    }

                    const upcomingPPV = ppvCalendar.find((ppv) => ppv.weeksAway <= 2);
                    if (upcomingPPV && Number(story.intensity || 0) < 5) {
                        story.intensity = Number(story.intensity || 0) + 1;
                    }
                }
                return story;
            });
            this.storylines = updatedStorylines;
            if (this.saveStorylinesToDb) await this.saveStorylinesToDb(updatedStorylines);
            else if (this.saveStorylines) await this.saveStorylines(updatedStorylines);

            for (const brand of (this.dataCache.brands || [])) {
                const prevBrand = this.currentBrand;
                this.currentBrand = brand;

                const roster = this.getRoster(brand);
                if (!roster || roster.length === 0) {
                    console.log(`Skipping ${brand} - no roster`);
                    continue;
                }
                roster.forEach((wrestler) => {
                    const weeksSinceLastMatch = this.calculateWeeksSinceLastMatch(wrestler, this.currentSeasonWeek);
                    const prevWins = Number(wrestler.previousWins || 0);
                    const winsNow = Number(wrestler.wins || 0);
                    const recentWins = winsNow - prevWins;

                    if (weeksSinceLastMatch > 3) {
                        wrestler.momentum = this.clamp(Number(wrestler.momentum ?? 50) - 5, 0, 100);
                        wrestler.momentum_state = 'falling';
                    }

                    if (recentWins >= 2) {
                        wrestler.momentum = this.clamp(Number(wrestler.momentum ?? 50) + 8, 0, 100);
                        wrestler.momentum_state = 'rising';
                    }

                    wrestler.previousWins = winsNow;
                });

                this.recalculatePowerRankings(roster);
                await this.saveRoster(brand, roster);
                this.currentBrand = prevBrand;
            }

            // Update injury system
            if (typeof this.updateInjuriesOnWeekAdvance === 'function') {
                this.updateInjuriesOnWeekAdvance();
            }

            // Update faction breakups
            if (typeof this.updateFactionBreakupsOnWeekAdvance === 'function') {
                this.updateFactionBreakupsOnWeekAdvance();
            }

            // Update all championship reigns (add days)
            const championships = this.getChampionships ? this.getChampionships() : [];
            championships.forEach(title => {
                if (title.currentReign) {
                    const currentWeek = this.currentSeasonWeek || 1;
                    title.currentReign.daysHeld = (currentWeek - title.currentReign.startWeek) * 7;
                }
            });
            if (typeof this.saveChampionships === 'function') {
                this.saveChampionships(championships);
            }

            const allShows = this.getHistoryCollection('shows');
            const nextWeek = this.currentSeasonWeek;
            const generatedShows = [];
            const previousBrand = this.currentBrand;

            for (const brand of (this.dataCache.brands || [])) {
                this.currentBrand = brand;
                const generated = this.generateShowOffline ? this.generateShowOffline() : null;
                if (!generated) continue;

                const maxSegments = 7;
                const showId = Date.now() + Math.floor(Math.random() * 100000);
                const segments = Array.from({ length: maxSegments }, (_, idx) => {
                    const seg = generated.segments?.[idx] || {};
                    const participants = seg.participants || '';
                    const type = seg.type || 'match';
                    return {
                        number: idx + 1,
                        type,
                        title: type === 'match' ? participants : (seg.notes || participants),
                        participants,
                        matchType: type === 'match' ? (seg.matchType || '') : '',
                        rivalryAction: seg.rivalryAction || '',
                        intensity: seg.intensity ?? '',
                        notes: seg.notes || '',
                        completed: false
                    };
                });

                const show = {
                    id: showId,
                    brand,
                    weekNumber: nextWeek,
                    date: generated.date || new Date().toISOString().split('T')[0],
                    segments
                };

                allShows.push(show);
                generatedShows.push(show);
            }

            this.currentBrand = previousBrand;
            allShows.sort((a, b) => (a.weekNumber - b.weekNumber) || (a.brand || '').localeCompare(b.brand || ''));
            await this.saveHistoryCollection('shows', allShows);

            this.showWeekAdvanceSummary(generatedShows, ppvCalendar);
            if (typeof this.generateNotifications === 'function') this.generateNotifications();
            this.showToast('Week advanced successfully!', 'success');
            this.renderAll();
        };

        app.previewNextWeek = function () {
            const preview = {
                rivalries: [],
                shows: [],
                ppvs: [],
                notifications: []
            };

            (this.storylines || []).filter((s) => s && s.active).forEach((story) => {
                preview.rivalries.push({
                    wrestlers: (story.wrestlers || []).join(' vs '),
                    currentWeek: story.currentWeek,
                    nextWeek: Number(story.currentWeek || 0) + 1,
                    status: (Number(story.currentWeek || 0) + 1) > Number(story.totalWeeks || 0) ? 'ENDING' : 'CONTINUING',
                    intensity: story.intensity
                });
            });

            const prevBrand = this.currentBrand;
            for (const brand of (this.dataCache.brands || [])) {
                this.currentBrand = brand;
                const show = this.generateShowOffline ? this.generateShowOffline() : null;
                if (show) preview.shows.push(show);
            }
            this.currentBrand = prevBrand;
            }

            // Update injury system
            if (typeof this.updateInjuriesOnWeekAdvance === 'function') {
                this.updateInjuriesOnWeekAdvance();
            }

            // Update faction breakups
            if (typeof this.updateFactionBreakupsOnWeekAdvance === 'function') {
                this.updateFactionBreakupsOnWeekAdvance();
            }

            // Update all championship reigns (add days)
            const championships = this.getChampionships ? this.getChampionships() : [];
            championships.forEach(title => {
                if (title.currentReign) {
                    const currentWeek = this.currentSeasonWeek || 1;
                    title.currentReign.daysHeld = (currentWeek - title.currentReign.startWeek) * 7;
                }
            });
            if (typeof this.saveChampionships === 'function') {
                this.saveChampionships(championships);

            const ppvCalendar = this.getHistoryCollection('ppvCalendar');
            (ppvCalendar || []).forEach((ppv) => {
                if (ppv.weeksAway === 1) {
                    preview.ppvs.push(`⚠️ ${ppv.name} NEXT WEEK!`);
                } else if (ppv.weeksAway === 2) {
                    preview.ppvs.push(`📅 ${ppv.name} in 2 weeks`);
                }
            });

            this._weekPreviewData = preview;
            this.displayWeekPreview(preview);
        };

        app.displayWeekPreview = function (preview) {
            const modal = document.getElementById('weekPreviewModal');
            const content = document.getElementById('weekPreviewContent');
            if (!modal || !content) return;

            const rivalries = preview?.rivalries || [];
            const shows = preview?.shows || [];
            const ppvs = preview?.ppvs || [];

            let html = '';

            if (ppvs.length > 0) {
                html += `<div style="margin-bottom:10px;">${ppvs.map((p) => `<div style=\"font-size:12px;\">${this.escapeHtml(p)}</div>`).join('')}</div>`;
            }

            html += `<div style="font-weight:600;margin:8px 0 6px;">Rivalries</div>`;
            html += rivalries.length > 0
                ? rivalries.map((r) => `
                    <div style="padding:8px;border:1px solid var(--border-subtle);border-radius:6px;margin-bottom:6px;">
                        <div style="font-size:12px;">${this.escapeHtml(r.wrestlers)}</div>
                        <div style="font-size:11px;color:var(--text-tertiary);">Week ${r.currentWeek} → ${r.nextWeek} · ${this.escapeHtml(r.status)} · Intensity ${r.intensity}/5</div>
                    </div>
                `).join('')
                : `<div style="font-size:12px;color:var(--text-tertiary);">No active rivalries.</div>`;

            html += `<div style="font-weight:600;margin:12px 0 6px;">Shows</div>`;
            html += shows.length > 0
                ? shows.map((s) => {
                    const segs = Array.isArray(s.segments) ? s.segments : [];
                    const matchupLines = segs
                        .filter((seg) => seg && seg.participants)
                        .slice(0, 7)
                        .map((seg) => `<div style=\"font-size:12px;\">- ${this.escapeHtml(seg.participants)}</div>`)
                        .join('');
                    return `
                        <div style="padding:10px;border:1px solid var(--border-subtle);border-radius:6px;margin-bottom:10px;">
                            <div style="font-size:13px;font-weight:600;">${this.escapeHtml((s.brand || '').toUpperCase())} · Week ${this.escapeHtml(String(s.weekNumber || ''))}</div>
                            <div style="margin-top:6px;">${matchupLines || `<div style=\"font-size:12px;color:var(--text-tertiary);\">No segments generated.</div>`}</div>
                        </div>
                    `;
                }).join('')
                : `<div style="font-size:12px;color:var(--text-tertiary);">No shows generated.</div>`;

            content.innerHTML = html;
            modal.classList.add('active');
        };

        app.closeWeekPreview = function () {
            const modal = document.getElementById('weekPreviewModal');
            if (modal) modal.classList.remove('active');
        };

        app.confirmWeekPreviewAdvance = function () {
            this.closeWeekPreview();
            if (typeof this.autoAdvanceWeek === 'function') {
                this.autoAdvanceWeek(true).catch((error) => {
                    console.error('Failed auto advancing week:', error);
                    this.showToast('Failed to advance week', 'error');
                });
            }
        };

        app.createSeasonCalendar = function () {
            const pleByMonth = [
                'Backlash',
                'King & Queen of the Ring',
                'Money in the Bank',
                'SummerSlam',
                'Bash in Berlin',
                'Bad Blood',
                'Crown Jewel',
                'Survivor Series',
                'Royal Rumble',
                'Elimination Chamber',
                'Fastlane',
                'WrestleMania',
                'WrestleMania'
            ];

            return Array.from({ length: 52 }, (_, idx) => {
                const week = idx + 1;
                const month = Math.ceil(week / 4);
                const weekInMonth = ((week - 1) % 4) + 1;
                const isPLE = weekInMonth === 4;
                const showLabel = isPLE ? 'PLE' : (weekInMonth % 2 === 1 ? 'RAW' : 'SmackDown');
                return {
                    week,
                    month,
                    weekInMonth,
                    label: showLabel,
                    event: isPLE ? pleByMonth[month - 1] : null,
                    isPLE
                };
            });
        };

        app.getCalendarWeekDetails = function (week = this.currentSeasonWeek) {
            if (!this.calendar || this.calendar.length === 0) return null;
            const safeWeek = this.clamp(week, 1, 52);
            return this.calendar[safeWeek - 1] || null;
        };

        app.getUpcomingPLEFromWeek = function (week = this.currentSeasonWeek) {
            if (!this.calendar || this.calendar.length === 0) return null;
            return this.calendar.find((entry) => entry.week >= week && entry.isPLE) || this.calendar[this.calendar.length - 1];
        };

        app.getSeasonModeForWeek = function (week = this.currentSeasonWeek) {
            const details = this.getCalendarWeekDetails(week);
            if (!details) return 'weekly';
            return details.weekInMonth === 4 ? 'ple' : 'weekly';
        };

        app.updateSeasonHeader = function () {
            const header = document.getElementById('seasonCalendarHeader');
            if (!header) return;
            const details = this.getCalendarWeekDetails();
            if (!details) return;
            const upcomingPLE = this.getUpcomingPLEFromWeek(details.week + 1);
            const modeLabel = details.isPLE ? 'Premium Live Event' : details.label;
            const upcomingLabel = upcomingPLE ? `${upcomingPLE.event} (Week ${upcomingPLE.week})` : 'TBD';

            header.innerHTML = `
                <div class="season-calendar-title">MONTH ${details.month} · WEEK ${details.weekInMonth} (SEASON WEEK ${details.week})</div>
                <div class="season-calendar-subtitle">${modeLabel} · Upcoming Event: ${upcomingLabel}</div>
            `;
        };

        app.runMedicalCheck = async function () {
            const brands = Object.keys(this.dataCache.superstars || {});
            for (const brand of brands) {
                const roster = this.getRoster(brand);
                let changed = false;
                roster.forEach((wrestler) => {
                    if (wrestler.status === 'Injured') {
                        wrestler.recovery_weeks = Math.max(0, Number(wrestler.recovery_weeks || 0) - 1);
                        if (wrestler.recovery_weeks === 0) {
                            wrestler.status = 'Active';
                            delete wrestler.recovery_weeks;
                        }
                        changed = true;
                    }
                });

                if (changed) {
                    this.recalculatePowerRankings(roster);
                    await this.saveRoster(brand, roster);
                }
            }
        };

        app.showSeasonRecap = function () {
            const overlay = document.getElementById('seasonRecapOverlay');
            const list = document.getElementById('seasonRecapList');
            if (!overlay || !list) return;

            const allSuperstars = Object.values(this.dataCache.superstars || {}).flat();
            const top = [...allSuperstars]
                .sort((a, b) => Number(b.power_ranking_score || 0) - Number(a.power_ranking_score || 0))
                .slice(0, 3);

            list.innerHTML = top.length > 0
                ? top.map((w, i) => `
                    <div class="season-recap-item">
                        <div>
                            <div class="season-recap-rank">#${i + 1}</div>
                            <div class="season-recap-name">${this.escapeHtml(w.name || 'Unknown')}</div>
                        </div>
                        <div class="season-recap-score">Score ${Number(w.power_ranking_score || 0).toFixed(1)}</div>
                    </div>
                `).join('')
                : '<div class="season-recap-item"><div class="season-recap-name">No ranking data available this season.</div></div>';

            overlay.classList.add('active');
        };

        app.startNewEra = async function () {
            this.currentSeasonWeek = 1;
            await this.setSetting('season_current_week', this.currentSeasonWeek);
            const overlay = document.getElementById('seasonRecapOverlay');
            if (overlay) overlay.classList.remove('active');
            this.updateSeasonHeader();
            this.renderCalendar();
            this.showToast('New Era begins! Season reset to Week 1.', 'success');
        };

        app.advanceSeason = async function () {
            if (!confirm('Advance to next season week?\n• Runs medical recovery checks\n• Updates calendar state')) return;

            await this.runMedicalCheck();
            this.currentSeasonWeek = this.clamp(this.currentSeasonWeek + 1, 1, 52);
            await this.setSetting('season_current_week', this.currentSeasonWeek);

            this.loadRoster(this.currentBrand);
            this.updateSeasonHeader();
            this.renderCalendar();

            if (this.currentSeasonWeek === 52) {
                this.showSeasonRecap();
                return;
            }

            this.showToast(`Advanced to Season Week ${this.currentSeasonWeek}`, 'success');
        };

        app.renderCalendar = function () {
            const shows = this.getShows();
            const grid = document.getElementById('calendarGrid');
            if (!grid) return;

            const startWeek = this.currentSeasonWeek;
            const weeks = Array.from({ length: 4 }, (_, i) => startWeek + i).filter((w) => w <= 52);
            let html = '';

            weeks.forEach((weekNum) => {
                const seasonWeek = this.getCalendarWeekDetails(weekNum);
                const isPLE = seasonWeek?.isPLE;
                html += `<div class="week-cell ${isPLE ? 'ppv' : ''}">`;
                html += `<div class="week-header">Week ${weekNum} · ${seasonWeek?.label || 'TV'}</div>`;
                html += `<div class="week-shows">`;

                const weekShows = shows.filter((s) => s.weekNumber === weekNum);
                weekShows.forEach((show) => {
                    const completedCount = show.segments.filter((s) => s.completed).length;
                    const totalCount = show.segments.length;
                    const statusClass = completedCount === totalCount ? 'completed' : completedCount > 0 ? 'partial' : '';
                    html += `
                        <div class="week-show-item ${statusClass}" onclick="app.jumpToShow(${show.id})">
                            <div class="week-show-brand">${show.brand}</div>
                            <div class="week-show-count">${completedCount}/${totalCount} segments</div>
                        </div>
                    `;
                });

                if (isPLE && seasonWeek?.event) {
                    html += `<div class="ppv-label">🏆 ${this.escapeHtml(seasonWeek.event)}</div>`;
                }

                html += `</div></div>`;
            });

            grid.innerHTML = html;
            this.updateSeasonHeader();
        };

        app.jumpToShow = function (showId) {
            this.currentShow = showId;
            this.switchTab('show');
            const selector = document.getElementById('showSelector');
            selector.value = showId;
            this.loadShow();
        };

        app.advanceWeek = function () {
            if (typeof this.autoAdvanceWeek === 'function') {
                this.autoAdvanceWeek().catch((error) => {
                    console.error('Failed auto advancing week:', error);
                    this.showToast('Failed to advance week', 'error');
                });
                return;
            }

            this.advanceSeason().catch((error) => {
                console.error('Failed advancing season:', error);
                this.showToast('Failed to advance season', 'error');
            });
        };
    }

    window.applyCalendarMixin = applyCalendarMixin;
})();
