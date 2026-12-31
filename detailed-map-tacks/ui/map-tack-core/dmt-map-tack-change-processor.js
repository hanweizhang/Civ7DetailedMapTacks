
import MapTackGenerics from './dmt-map-tack-generics.js';
import MapTackStore from './dmt-map-tack-store.js';
import MapTackUtils from './dmt-map-tack-utils.js';
import MapTackValidator from './dmt-map-tack-validator.js';
import MapTackYield from './dmt-map-tack-yield.js';

class MapTackChangeProcessorSingleton {
    /**
     * Singleton accessor
     */
    static getInstance() {
        if (!MapTackChangeProcessorSingleton.singletonInstance) {
            MapTackChangeProcessorSingleton.singletonInstance = new MapTackChangeProcessorSingleton();
        }
        return MapTackChangeProcessorSingleton.singletonInstance;
    }
    constructor() {
        engine.whenReady.then(() => { this.onReady(); });
    }
    onReady() {
        engine.on("AddMapTackRequest", this.onAddMapTackRequest, this);
        engine.on("RemoveMapTackRequest", this.onRemoveMapTackRequest, this);
        engine.on("MapTackLoadedFromStore", this.onMapTackLoadedFromStore, this);
        // Game update events
        engine.on("ConstructibleAddedToMap", this.onConstructibleAdded, this);
        engine.on("ConstructibleRemovedFromMap", this.onConstructibleRemoved, this);
        engine.on("PlotVisibilityChanged", this.onPlotVisibilityChanged, this);
        engine.on('LocalPlayerTurnBegin', this.onLocalPlayerTurnBegin, this);
    }
    onAddMapTackRequest(mapTackData) {
        MapTackStore.addMapTack(mapTackData);
        this.onPlotDetailsUpdated(mapTackData.x, mapTackData.y);
        if (MapTackUtils.isCityCenter(mapTackData.type)) {
            engine.trigger("CityCenterMapTackUpdated");
        }
    }
    onRemoveMapTackRequest(mapTackData) {
        MapTackStore.removeMapTack(mapTackData);
        this.onPlotDetailsUpdated(mapTackData.x, mapTackData.y);
        if (MapTackUtils.isCityCenter(mapTackData.type)) {
            engine.trigger("CityCenterMapTackUpdated");
        }
    }
    onConstructibleAdded(data) {
        const x = data.location.x;
        const y = data.location.y;
        const builtType = GameInfo.Constructibles
            .lookup(data.constructibleType)?.ConstructibleType;
        const type = this.getMatchingMapTackType(x, y, builtType);
        const mapTackData = { x, y, type };
        MapTackStore.removeMapTack(mapTackData);
        this.onPlotDetailsUpdated(x, y);
        if (MapTackUtils.isCityCenter(mapTackData.type)) {
            engine.trigger("CityCenterMapTackUpdated");
        }
    }
    getMatchingMapTackType(x, y, builtType) {
        if (!builtType || MapTackUtils.isSlotless(builtType)) return builtType;
        // get all tacks present
        const tacks = MapTackStore.retrieveMapTacks(x, y);
        // find the most specific matching tack type
        let type = builtType;  // default to exact matching
        let typeSet;  // best-matching set so far
        for (const tack of tacks) {
            // always match exact tack if possible
            if (tack.type == builtType) return builtType;
            // otherwise, only consider generics
            if (!MapTackGenerics.isGenericMapTack(tack.type)) continue;
            // get the matching constructibles
            const valid = MapTackGenerics.getFulfillingConstructibles(tack.type);
            if (MapTackGenerics.isGenericUniqueQuarter(tack.type)) {
                // special case: Unique Quarter tack
                const plot = MapTackUtils.getConstructiblesAtPlot(x, y);
                // only match if all required buildings are present
                if ([...valid].some(type => !plot.some(c => c.type == type))) continue;
                return tack.type;
            }
            if (typeSet && typeSet.size <= valid.size) continue;  // more specific match
            if (!valid.has(builtType)) continue;  // not a match
            // found a matching generic
            type = tack.type;
            typeSet = valid;
        }
        return type;
    }
    onConstructibleRemoved(data) {
        this.onPlotDetailsUpdated(data.location.x, data.location.y);
    }
    onPlotVisibilityChanged(data) {
        this.onPlotDetailsUpdated(data.location.x, data.location.y);
    }
    onPlotDetailsUpdated(x, y) {
        // Check for updates near the changed plot.
        const plotsUpdated = this.updateAdjacentMapTacks(x, y, true);
        // Make sure the changed plot is added.
        plotsUpdated.add(this.getMapTackKey(x, y));
        const mapTackStructList = MapTackStore.getCachedMapTackStructs(plotsUpdated);
        this.triggerMapTackUIUpdate(mapTackStructList);
    }
    onLocalPlayerTurnBegin() {
        const plotsUpdated = this.updateAllMapTacks();
        const mapTackStructList = MapTackStore.getCachedMapTackStructs(plotsUpdated);
        this.triggerMapTackUIUpdate(mapTackStructList);
    }
    onMapTackLoadedFromStore() {
        const mapTackStructList = MapTackStore.getCachedMapTackStructs();
        this.triggerMapTackUIUpdate(mapTackStructList);
        if (mapTackStructList.some(struct => struct?.mapTackList.some(mapTack => MapTackUtils.isCityCenter(mapTack.type)))) {
            engine.trigger("CityCenterMapTackUpdated");
        }
    }
    triggerMapTackUIUpdate(mapTackStructList) {
        engine.trigger("MapTackUIUpdated", mapTackStructList);
    }
    updateAllMapTacks() {
        MapTackUtils.togglePlotDetailsCache(true);
        const plotsUpdated = this.updateMapTacks(MapTackStore.getCachedMapTackStructs());
        MapTackUtils.togglePlotDetailsCache(false);
        return plotsUpdated;
    }
    updateAdjacentMapTacks(x, y, includeSelf) {
        MapTackUtils.togglePlotDetailsCache(true);
        const plotsUpdated = this.updateMapTacks(MapTackUtils.getAdjacentMapTackStructs(x, y, includeSelf));
        MapTackUtils.togglePlotDetailsCache(false);
        return plotsUpdated;
    }
    updateMapTacks(mapTackStructs) {
        const plotsUpdated = new Set();
        const additionalPlotCenterToUpdate = new Set();
        for (const { x, y, mapTackList } of mapTackStructs) {
            const newMapTackList = [];
            for (const mapTack of mapTackList) {
                const newMapTack = {
                    x: mapTack.x,
                    y: mapTack.y,
                    type: mapTack.type,
                    classType: mapTack.classType,
                    validStatus: MapTackValidator.isValid(mapTack.x, mapTack.y, mapTack.type, []),
                    yieldDetails: MapTackYield.getYieldDetails(mapTack.x, mapTack.y, mapTack.type)
                };
                newMapTackList.push(newMapTack);
                if (mapTack.validStatus.isValid != newMapTack.validStatus.isValid) {
                    // If the valid status of a plot has changed, queue it as a center to cascade the update.
                    additionalPlotCenterToUpdate.add(this.getMapTackKey(mapTack.x, mapTack.y));
                }
            }
            if (JSON.stringify(newMapTackList) != JSON.stringify(mapTackList)) {
                MapTackStore.updateMapTacks(x, y, newMapTackList);
                plotsUpdated.add(this.getMapTackKey(x, y));
            }
        }
        if (additionalPlotCenterToUpdate.size > 0) {
            for (const plotCenterKey of additionalPlotCenterToUpdate) {
                const [plotCenterX, plotCenterY] = plotCenterKey.split('-').map(Number);
                const subUpdates = this.updateMapTacks(MapTackUtils.getAdjacentMapTackStructs(plotCenterX, plotCenterY, false));
                subUpdates.forEach(plot => plotsUpdated.add(plot));
            }
        }
        return plotsUpdated;
    }
    getMapTackKey(x, y) {
        return `${x}-${y}`;
    }
}

const MapTackChangeProcessor = MapTackChangeProcessorSingleton.getInstance();
export { MapTackChangeProcessor as default };
