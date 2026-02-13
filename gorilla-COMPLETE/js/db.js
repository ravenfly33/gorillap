(function () {
    function applyDbMixin(app) {
        if (!app) return;

        app.getSetting = function (key, fallback = null) {
            return this.dataCache.settings[key] !== undefined ? this.dataCache.settings[key] : fallback;
        };

        app.setSetting = async function (key, value) {
            this.dataCache.settings[key] = value;
            if (this.storageMode === 'localStorage') {
                try {
                    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
                } catch (error) {
                    console.error('Failed writing to localStorage:', error);
                    if (error.name === 'QuotaExceededError') {
                        if (typeof this.showToast === 'function') {
                            this.showToast('Storage full! Export your data and clear old shows.', 'error');
                        }
                    } else {
                        if (typeof this.showToast === 'function') {
                            this.showToast('Failed to save data. Check console.', 'error');
                        }
                    }
                }
                return;
            }
            if (!this.db) return;
            await this.db.Settings.put({ key, value, updatedAt: new Date().toISOString() });
        };

        app.saveHistoryCollection = async function (key, value) {
            this.dataCache.history[key] = this.deepClone(value);
            if (this.storageMode === 'localStorage') {
                try {
                    localStorage.setItem(key, JSON.stringify(this.deepClone(value)));
                } catch (error) {
                    console.error('Failed writing history to localStorage:', error);
                    if (error.name === 'QuotaExceededError') {
                        if (typeof this.showToast === 'function') {
                            this.showToast('Storage full! Export your data.', 'error');
                        }
                    }
                }
                return;
            }
            if (!this.db) return;
            await this.db.History.put({ key, value: this.deepClone(value), updatedAt: new Date().toISOString() });
        };

        app.getHistoryCollection = function (key) {
            return this.deepClone(this.dataCache.history[key] || []);
        };

        app.initializeStorage = async function () {
            if (typeof Dexie !== 'undefined') {
                try {
                    this.db = new Dexie('GorillaPositionVault');
                    this.db.version(1).stores({
                        Superstars: 'brand, updatedAt',
                        Rivalries: 'id, brand, updatedAt',
                        History: 'key, updatedAt',
                        Settings: 'key, updatedAt'
                    });
                    await this.db.open();
                    this.storageMode = 'indexeddb';
                    await this.migrateLocalStorageToDexie();
                    await this.loadDexieDataToCache();
                    console.log('Storage: IndexedDB active');
                    return;
                } catch (error) {
                    console.error('IndexedDB failed, falling back to localStorage:', error);
                }
            }

            this.storageMode = 'localStorage';
            this.db = null;
            await this.loadLocalStorageToCache();
            if (typeof this.showToast === 'function') {
                this.showToast('Running in offline mode (localStorage)', 'info');
            }
            console.log('Storage: localStorage active');
        };

        app.loadLocalStorageToCache = async function () {
            const defaultBrands = this.getDefaultBrands();
            const brands = JSON.parse(localStorage.getItem('brands') || JSON.stringify(defaultBrands));
            this.dataCache.brands = Array.isArray(brands) && brands.length > 0 ? brands : defaultBrands;

            this.dataCache.superstars = {};
            this.dataCache.brands.forEach((brand) => {
                this.dataCache.superstars[brand] = JSON.parse(localStorage.getItem(`roster_${brand}`) || '[]');
            });

            this.dataCache.storylines = JSON.parse(localStorage.getItem('storylines') || '[]');
            this.storylines = this.deepClone(this.dataCache.storylines);

            this.dataCache.history = {
                ppvCalendar: JSON.parse(localStorage.getItem('ppvCalendar') || '[]'),
                shows: JSON.parse(localStorage.getItem('shows') || '[]'),
                championships: JSON.parse(localStorage.getItem('championships') || '[]'),
                factions: JSON.parse(localStorage.getItem('factions') || '[]')
            };

            this.shows = this.deepClone(this.dataCache.history.shows);
            this.championships = this.deepClone(this.dataCache.history.championships);
            this.factions = this.deepClone(this.dataCache.history.factions);

            this.dataCache.settings = {};
            ['gemini_api_key', 'app_theme', 'show_video_intro', 'default_brand', 'auto_save'].forEach((key) => {
                const value = localStorage.getItem(key);
                if (value !== null) {
                    this.dataCache.settings[key] = value === 'true' ? true : value === 'false' ? false : value;
                }
            });

            this.apiKey = this.getSetting('gemini_api_key', '');

            const preferredBrand = this.getSetting('default_brand', this.currentBrand);
            if (preferredBrand && this.dataCache.brands.includes(preferredBrand)) {
                this.currentBrand = preferredBrand;
            }
        };

        app.migrateLocalStorageToDexie = async function () {
            if (!this.db) return;
            const migrationKey = 'migration_localstorage_v1_complete';
            const existingMigration = await this.db.Settings.get(migrationKey);
            if (existingMigration && existingMigration.value === true) return;

            const defaultBrands = this.getDefaultBrands();
            const storedBrands = JSON.parse(localStorage.getItem('brands') || JSON.stringify(defaultBrands));
            const brands = Array.from(new Set([...(Array.isArray(storedBrands) ? storedBrands : []), ...defaultBrands]));

            await this.db.Settings.put({ key: 'brands', value: brands, updatedAt: new Date().toISOString() });

            for (const brand of brands) {
                const roster = JSON.parse(localStorage.getItem(`roster_${brand}`) || '[]');
                await this.db.Superstars.put({ brand, roster, updatedAt: new Date().toISOString() });
            }

            const legacyStorylines = JSON.parse(localStorage.getItem('storylines') || '[]');
            if (legacyStorylines.length > 0) {
                await this.db.Rivalries.bulkPut(legacyStorylines.map((storyline) => ({
                    ...storyline,
                    updatedAt: new Date().toISOString()
                })));
            }

            const historyKeys = ['ppvCalendar', 'shows', 'championships', 'factions'];
            for (const key of historyKeys) {
                const value = JSON.parse(localStorage.getItem(key) || '[]');
                await this.db.History.put({ key, value, updatedAt: new Date().toISOString() });
            }

            const settingKeys = ['gemini_api_key', 'app_theme', 'show_video_intro', 'default_brand', 'auto_save'];
            for (const key of settingKeys) {
                const rawValue = localStorage.getItem(key);
                if (rawValue !== null) {
                    let parsed = rawValue;
                    if (rawValue === 'true' || rawValue === 'false') parsed = rawValue === 'true';
                    await this.db.Settings.put({ key, value: parsed, updatedAt: new Date().toISOString() });
                }
            }

            await this.db.Settings.put({ key: migrationKey, value: true, updatedAt: new Date().toISOString() });
        };

        app.loadDexieDataToCache = async function () {
            if (!this.db) return;

            const [settingsRows, superstarRows, rivalryRows, historyRows] = await Promise.all([
                this.db.Settings.toArray(),
                this.db.Superstars.toArray(),
                this.db.Rivalries.toArray(),
                this.db.History.toArray()
            ]);

            this.dataCache.settings = {};
            settingsRows.forEach((row) => {
                this.dataCache.settings[row.key] = row.value;
            });

            const savedBrands = this.getSetting('brands', this.getDefaultBrands());
            this.dataCache.brands = Array.isArray(savedBrands) && savedBrands.length > 0 ? savedBrands : this.getDefaultBrands();

            this.dataCache.superstars = {};
            superstarRows.forEach((row) => {
                this.dataCache.superstars[row.brand] = row.roster || [];
            });

            this.dataCache.storylines = rivalryRows.map(({ updatedAt, ...storyline }) => storyline);
            this.storylines = this.deepClone(this.dataCache.storylines);

            this.dataCache.history = {
                ppvCalendar: [],
                shows: [],
                championships: [],
                factions: []
            };
            historyRows.forEach((row) => {
                this.dataCache.history[row.key] = row.value || [];
            });

            this.shows = this.getHistoryCollection('shows');
            this.championships = this.getHistoryCollection('championships');
            this.factions = this.getHistoryCollection('factions');
            this.apiKey = this.getSetting('gemini_api_key', '');

            const preferredBrand = this.getSetting('default_brand', this.currentBrand);
            if (preferredBrand && this.dataCache.brands.includes(preferredBrand)) {
                this.currentBrand = preferredBrand;
            }
        };

        app.saveRosterToDb = async function (brand, roster) {
            await this.safeDbOperation(
                async () => {
                    await this.db.Superstars.put({
                        brand,
                        roster: this.deepClone(roster),
                        updatedAt: new Date().toISOString()
                    });
                },
                async () => {
                    localStorage.setItem(`roster_${brand}`, JSON.stringify(roster));
                }
            );
            this.dataCache.superstars[brand] = this.deepClone(roster);
        };

        app.saveStorylinesToDb = async function (storylines) {
            await this.safeDbOperation(
                async () => {
                    await this.db.Rivalries.clear();
                    if (Array.isArray(storylines) && storylines.length > 0) {
                        await this.db.Rivalries.bulkPut(this.deepClone(storylines).map(s => ({
                            ...s,
                            updatedAt: new Date().toISOString()
                        })));
                    }
                },
                async () => {
                    localStorage.setItem('storylines', JSON.stringify(storylines));
                }
            );
            this.dataCache.storylines = this.deepClone(storylines);
        };

        app.safeDbOperation = async function (operation, fallbackOperation) {
            if (!this.db || this.storageMode === 'localStorage') {
                return await fallbackOperation();
            }

            try {
                return await operation();
            } catch (error) {
                console.error('Database operation failed, using fallback:', error);
                return await fallbackOperation();
            }
        };

        app.deleteDexieDatabase = async function () {
            if (!this.db) return;
            await this.db.delete();
        };
    }

    window.applyDbMixin = applyDbMixin;
})();
