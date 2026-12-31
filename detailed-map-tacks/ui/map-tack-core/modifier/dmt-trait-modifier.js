
class TraitModifierSingleton {
    /**
     * Singleton accessor
     */
    static getInstance() {
        if (!TraitModifierSingleton.singletonInstance) {
            TraitModifierSingleton.singletonInstance = new TraitModifierSingleton();
        }
        return TraitModifierSingleton.singletonInstance;
    }
    leaderTraits = new Set();
    civilizationTraits = new Set();
    modifiers = new Set();
    syncreticTraits = new Set();
    syncreticChoice = SyncreticChoiceTypes.NO_SYNCRETIC_CHOICE;
    constructor() {
        engine.whenReady.then(() => { this.onReady(); });
    }
    onReady() {
        this.cacheData();
    }
    cacheData() {
        // Only cache for local player's traits.
        const player = Players.get(GameContext.localPlayerID);
        // Get leader traits.
        const leaderTypeIndex = player.leaderType;
        const leaderType = GameInfo.Leaders.lookup(leaderTypeIndex)?.LeaderType;
        // Get traits for the leader.
        this.leaderTraits = new Set(
            GameInfo.LeaderTraits
                .filter(e => e.LeaderType == leaderType)
                .map(e => e.TraitType)
        );
        // Get civilization traits.
        const civilizationTypeIndex = player.civilizationType;
        const civilizationType = GameInfo.Civilizations.lookup(civilizationTypeIndex)?.CivilizationType;
        // Get traits for the civilization.
        this.civilizationTraits = new Set(
            GameInfo.CivilizationTraits
                .filter(e => e.CivilizationType == civilizationType)
                .map(e => e.TraitType)
        );
        // Get modifiers for all traits.
        this.modifiers = new Set(
            GameInfo.TraitModifiers
            .filter(e =>
                this.leaderTraits.has(e.TraitType) ||
                this.civilizationTraits.has(e.TraitType))
            .map(e => e.ModifierId)
        );
        // Get syncretism choice.
        this.syncreticChoice = player.Identity.getSyncreticChoiceType();
        if (this.syncreticChoice != SyncreticChoiceTypes.NO_SYNCRETIC_CHOICE) {
            const syncreticCivType = player.Identity.getSyncreticCivType();
            const civ = GameInfo.Civilizations.lookup(syncreticCivType);
            this.syncreticTraits = new Set(
                GameInfo.CivilizationTraits
                .filter(e => e.CivilizationType == civ.CivilizationType)
                .map(e => e.TraitType)
            );
        }
    }
    isModifierActive(modifierId) {
        return this.modifiers.has(modifierId);
    }
    isTraitActive(traitType) {
        return this.leaderTraits.has(traitType) || this.civilizationTraits.has(traitType);
    }
    isSyncreticChoiceActive(traitType, choiceType) {
        return this.syncreticChoice == choiceType && this.syncreticTraits.has(traitType);
    }
}

const TraitModifier = TraitModifierSingleton.getInstance();
export { TraitModifier as default };
