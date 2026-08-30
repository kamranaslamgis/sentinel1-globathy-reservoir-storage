// ============================================================================
// Sentinel-1 and GLOBathy Reservoir Area–Elevation–Volume Storage App
// Simly Reservoir, Khanpur Reservoir and Rawal Lake
// ============================================================================

// ----------------------------- CONFIG ----------------------------------------

// Reservoir AOI FeatureCollection.
// Users must first upload `reservoir_aoi.geojson` to their Google Earth Engine
// Assets and replace the path below with the asset ID created in their account.

var AOI_ASSET =
  'projects/your-project/assets/reservoir_aoi';


var START_YEAR = 2024;
var END_YEAR = 2025;

var S1_THRESH_DB = -16;
var SLOPE_MAX_DEG = 10;
var FOCAL_RADIUS_M = 30;
var ORBIT_PASS = 'ASCENDING';
var JRC_OCCURRENCE = 10;

// CRS used for publication-figure raster exports.
// All three reservoirs fall within UTM Zone 43N.
var FIGURE_EXPORT_CRS = 'EPSG:32643';

// Published gross reservoir capacities used for capacity scaling.
// Units: acre-feet.
var REFERENCE_CAPACITY_AF = {
  'Simly Reservoir': 28750,
  'Khanpur Reservoir': 94070,
  'Rawal Lake': 47500
};

// Unit conversion:
// 1 acre-foot = 1233.48184 m³
var ACRE_FT_TO_MCM = 0.00123348184;


// GLOBathy modeled bathymetry
var GLOBATHY_ASSET =
  'projects/sat-io/open-datasets/GLOBathy/GLOBathy_bathymetry';

// -----------------------------------------------------------------------------
// VISUALIZATION SETTINGS FOR PUBLICATION FIGURES
// These settings affect display only, not calculations.
// -----------------------------------------------------------------------------

var S1_FIG_VIS = {
  min: -25,
  max: -5,
  palette: [
    '101010',
    '404040',
    '808080',
    'bfbfbf',
    'f2f2f2'
  ]
};

var WATER_FIG_VIS = {
  palette: ['00A6C8']
};

// Common 0–30 m scale for all three reservoirs.
// This allows direct visual comparison of bathymetry.
var GLOBATHY_VIS = {
  min: 0,
  max: 30,
  palette: [
    'f7fbff',
    'deebf7',
    'c6dbef',
    '9ecae1',
    '6baed6',
    '3182bd',
    '08519c',
    '08306b'
  ]
};

// Vertical interval used for GLOBathy h-A-V modeling
var HAV_STEP_M = 0.5;

// ----------------------------- DATA ------------------------------------------

var AOIs = ee.FeatureCollection(AOI_ASSET);
var AOI_LIST = AOIs.toList(AOIs.size());
var AOI_COUNT = AOIs.size().getInfo();

var YEARS = ee.List
  .sequence(START_YEAR, END_YEAR)
  .getInfo();

var MONTHS = [
  {label: 'January', value: '1'},
  {label: 'February', value: '2'},
  {label: 'March', value: '3'},
  {label: 'April', value: '4'},
  {label: 'May', value: '5'},
  {label: 'June', value: '6'},
  {label: 'July', value: '7'},
  {label: 'August', value: '8'},
  {label: 'September', value: '9'},
  {label: 'October', value: '10'},
  {label: 'November', value: '11'},
  {label: 'December', value: '12'}
];

var globathy = ee.Image(GLOBATHY_ASSET)
  .select(0)
  .rename('depth_m');


// ----------------------------- AOI LABELS ------------------------------------

var nameProperties = [
  'name', 'Name', 'site', 'Site',
  'label', 'Label', 'TITLE', 'Title'
];

var labels = null;

for (var i = 0; i < nameProperties.length; i++) {

  var values = AOIs
    .aggregate_array(nameProperties[i])
    .getInfo();

  if (values && values.length === AOI_COUNT) {

    var valid = values.some(function(value) {
      return value !== null &&
             value !== undefined &&
             String(value).trim() !== '';
    });

    if (valid) {
      labels = values.map(function(value, index) {
        return value
          ? String(value)
          : 'Site ' + (index + 1);
      });
      break;
    }
  }
}

if (!labels) {
  labels = Array.from(
    {length: AOI_COUNT},
    function(_, index) {
      return 'Site ' + (index + 1);
    }
  );
}


// ----------------------------- UI -------------------------------------------

var titlePanel = ui.Panel({
  style: {
    position: 'top-center',
    width: '430px',
    backgroundColor: 'rgba(255,255,255,0.75)'
  }
});

titlePanel.add(ui.Label({
  value: 'Sentinel-1 Reservoir Area and Storage',
  style: {
    fontSize: '22px',
    fontWeight: 'bold',
    textAlign: 'center',
    padding: '8px'
  }
}));

Map.add(titlePanel);

var panel = ui.Panel({
  style: {
    position: 'top-right',
    width: '290px',
    padding: '10px',
    backgroundColor: 'rgba(255,255,255,0.90)'
  }
});

ui.root.insert(0, panel);

var siteSelect = ui.Select({
  items: labels.map(function(label, index) {
    return {
      label: label,
      value: String(index)
    };
  }),
  value: AOI_COUNT > 0 ? '0' : null,
  style: {stretch: 'horizontal'}
});

var yearSelect = ui.Select({
  items: YEARS.map(function(year) {
    return String(year);
  }),
  value: String(END_YEAR),
  style: {stretch: 'horizontal'}
});

var monthSelect = ui.Select({
  items: MONTHS,
  value: '1',
  style: {stretch: 'horizontal'}
});

var runMonthButton = ui.Button({
  label: 'Run Selected Month',
  style: {
    stretch: 'horizontal',
    margin: '8px 0 4px 0'
  },
  onClick: runSelectedMonth
});

var runYearButton = ui.Button({
  label: 'Generate Annual Time Series',
  style: {
    stretch: 'horizontal',
    margin: '4px 0'
  },
  onClick: runAnnualSeries
});

var exportFigureButton = ui.Button({
  label: 'Export Figure Rasters',
  style: {
    stretch: 'horizontal',
    margin: '4px 0'
  },
  onClick: exportFigureRasters
});


var statsPanel = ui.Panel();
var chartPanel = ui.Panel();

panel.add(ui.Label('Reservoir', {
  fontWeight: 'bold'
}));
panel.add(siteSelect);

panel.add(ui.Label('Year', {
  fontWeight: 'bold',
  margin: '8px 0 0 0'
}));
panel.add(yearSelect);

panel.add(ui.Label('Month', {
  fontWeight: 'bold',
  margin: '8px 0 0 0'
}));
panel.add(monthSelect);

panel.add(runMonthButton);
panel.add(runYearButton);
panel.add(exportFigureButton);

panel.add(ui.Label('Results', {
  fontWeight: 'bold',
  margin: '10px 0 4px 0'
}));

panel.add(statsPanel);
panel.add(chartPanel);


// ----------------------------- HELPERS ---------------------------------------

function clearMapLayers() {
  while (Map.layers().length() > 0) {
    Map.layers().remove(Map.layers().get(0));
  }
}

function addStatRow(name, value) {
  statsPanel.add(
    ui.Label(name + ': ' + value)
  );
}



function monthDateRange(year, month) {
  year = ee.Number(year);
  month = ee.Number(month);

  var start = ee.Date.fromYMD(year, month, 1);

  return {
    start: start,
    end: start.advance(1, 'month')
  };
}

function selectedReservoir() {

  var selected = siteSelect.getValue();

  if (selected === null) {
    return null;
  }

  var index = parseInt(selected, 10);
  var feature = ee.Feature(AOI_LIST.get(index));

  return {
    label: labels[index],
    feature: feature,
    geometry: feature.geometry()
  };
}

function standardReservoirName(name) {

  var value = String(name).toLowerCase();

  if (value.indexOf('simly') >= 0) {
    return 'Simly Reservoir';
  }

  if (value.indexOf('khanpur') >= 0) {
    return 'Khanpur Reservoir';
  }

  if (value.indexOf('rawal') >= 0) {
    return 'Rawal Lake';
  }

  return String(name);
}

function getPublishedCapacityMCM(reservoirName) {

  var capacityAF =
    REFERENCE_CAPACITY_AF[reservoirName];

  if (capacityAF === undefined) {
    return null;
  }

  return ee.Number(capacityAF)
    .multiply(ACRE_FT_TO_MCM);
}

// ----------------------------- JRC REFERENCE ---------------------------------

function addJRCReference(aoi) {

  var occurrence = ee.Image(
    'JRC/GSW1_4/GlobalSurfaceWater'
  )
    .select('occurrence')
    .clip(aoi);

  var reference = occurrence
    .gte(JRC_OCCURRENCE)
    .selfMask();

  Map.addLayer(
    reference,
    {palette: ['0000ff']},
    'JRC Water Reference',
    false
  );

  return reference;
}


// ----------------------------- GLOBathy Inspection ------------------------------------

// 2) GLOBathy modeled bathymetry
function runGLOBathy(aoi) {

  // Retain only positive modeled depths
  var depth = globathy
    .updateMask(globathy.gt(0))
    .clip(aoi);

  //Map.addLayer(
  //  depth,
  //  GLOBATHY_VIS,
  //  'GLOBathy Modeled Depth (m)',
  //  false
  //);

  // Calculate basic bathymetric statistics
  var stats = depth.reduceRegion({
    reducer: ee.Reducer.minMax()
      .combine({
        reducer2: ee.Reducer.mean(),
        sharedInputs: true
      }),
    geometry: aoi,
    scale: 30,
    maxPixels: 1e9,
    bestEffort: true
  });

  // Approximate full-footprint area represented by GLOBathy
  var footprintAreaM2 = depth
    .mask()
    .multiply(ee.Image.pixelArea())
    .reduceRegion({
      reducer: ee.Reducer.sum(),
      geometry: aoi,
      scale: 30,
      maxPixels: 1e9,
      bestEffort: true
    })
    .get('depth_m');

  var footprintAreaKm2 = ee.Number(
    ee.Algorithms.If(
      footprintAreaM2,
      footprintAreaM2,
      0
    )
  ).divide(1e6);

  return {
    image: depth,
    stats: stats,
    footprintAreaKm2: footprintAreaKm2
  };
}


// ----------------------------- SENTINEL-1 ------------------------------------

function sentinel1Collection(aoi, start, end) {

  return ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(start, end)
    .filter(
      ee.Filter.eq('instrumentMode', 'IW')
    )
    .filter(
      ee.Filter.listContains(
        'transmitterReceiverPolarisation',
        'VV'
      )
    )
    .filter(
      ee.Filter.eq(
        'orbitProperties_pass',
        ORBIT_PASS
      )
    )
    .select('VV');
}

function processMonth(aoi, year, month) {

  var dates = monthDateRange(year, month);

  var collection = sentinel1Collection(
    aoi,
    dates.start,
    dates.end
  );

  var imageCount = collection.size();

  var emptyImage = ee.Image.constant(0)
    .rename('VV')
    .updateMask(ee.Image.constant(0))
    .clip(aoi);

  var median = ee.Image(
    ee.Algorithms.If(
      imageCount.gt(0),
      collection.median().clip(aoi),
      emptyImage
    )
  );

  var smoothed = median
    .focal_mean(
      FOCAL_RADIUS_M,
      'circle',
      'meters'
    )
    .rename('VV')
    .clip(aoi);

  var dem = ee.Image('USGS/SRTMGL1_003');

  var slope = ee.Terrain.slope(dem);

  var terrainMask = slope.lt(
    SLOPE_MAX_DEG
  );

  var waterMask = smoothed
    .lt(S1_THRESH_DB)
    .and(terrainMask)
    .rename('water')
    .selfMask()
    .clip(aoi);

  var areaResult = waterMask
    .multiply(ee.Image.pixelArea())
    .reduceRegion({
      reducer: ee.Reducer.sum(),
      geometry: aoi,
      scale: 10,
      maxPixels: 1e10,
      bestEffort: true
    });

  var rawArea = areaResult.get('water');

  var areaM2 = ee.Number(
    ee.Algorithms.If(
      imageCount.gt(0),
      ee.Algorithms.If(
        rawArea,
        rawArea,
        0
      ),
      0
    )
  );

  return {
    imageCount: imageCount,
    median: median,
    smoothed: smoothed,
    waterMask: waterMask,
    areaM2: areaM2,
    areaKm2: areaM2.divide(1e6)
  };
}


// ---------------------- GLOBathy h-A-V MODEL -------------------------------

// Return positive modeled bathymetric depths inside the reservoir AOI.
function getGlobathyDepth(aoi) {

  return globathy
    .updateMask(globathy.gt(0))
    .clip(aoi)
    .rename('depth_m');
}


// Build a relative head-area-volume (h-A-V) curve from GLOBathy.
//
// GLOBathy depth is treated as depth below the modeled full-water surface.
//
// At drawdown z:
//
// remaining water depth = depth - z
// wet pixels satisfy depth > z
//
// Area:
// A(z) = sum(pixel area where depth > z)
//
// Volume:
// V(z) = sum((depth - z) × pixel area)
function buildGlobathyHAVCurve(aoi) {

  var depth = getGlobathyDepth(aoi);

  var maxDepthResult = depth.reduceRegion({
    reducer: ee.Reducer.max(),
    geometry: aoi,
    scale: 30,
    maxPixels: 1e9,
    bestEffort: true
  });

  var maxDepth = ee.Number(
    maxDepthResult.get('depth_m')
  );

  var drawdownLevels = ee.List.sequence(
    0,
    maxDepth,
    HAV_STEP_M
  );

  return ee.FeatureCollection(
    drawdownLevels.map(function(drawdown) {

      drawdown = ee.Number(drawdown);

      // Pixels still inundated at this drawdown.
      var wetMask = depth
        .gt(drawdown)
        .rename('wet');

      // Remaining water-surface area.
      var areaResult = wetMask
        .selfMask()
        .multiply(ee.Image.pixelArea())
        .reduceRegion({
          reducer: ee.Reducer.sum(),
          geometry: aoi,
          scale: 30,
          maxPixels: 1e9,
          bestEffort: true
        });

      var areaM2 = ee.Number(
        ee.Algorithms.If(
          areaResult.get('wet'),
          areaResult.get('wet'),
          0
        )
      );

      // Remaining depth after drawdown.
      var remainingDepth = depth
        .subtract(drawdown)
        .max(0)
        .updateMask(wetMask)
        .rename('remaining_depth_m');

      // Volume = depth × pixel area.
      var volumeResult = remainingDepth
        .multiply(ee.Image.pixelArea())
        .reduceRegion({
          reducer: ee.Reducer.sum(),
          geometry: aoi,
          scale: 30,
          maxPixels: 1e9,
          bestEffort: true
        });

      var volumeM3 = ee.Number(
        ee.Algorithms.If(
          volumeResult.get('remaining_depth_m'),
          volumeResult.get('remaining_depth_m'),
          0
        )
      );

      // Relative level above the modeled deepest point.
      var relativeLevel = maxDepth.subtract(drawdown);

      return ee.Feature(null, {
        drawdown_m: drawdown,
        relative_level_m: relativeLevel,
        area_km2: areaM2.divide(1e6),
        storage_m3: volumeM3,
        storage_mcm: volumeM3.divide(1e6)
      });
    })
  );
}


// Calculate the portion of the Sentinel-1 water mask that overlaps
// valid GLOBathy bathymetry.
function getSarGlobathyOverlap(waterMask, aoi) {

  var depth = getGlobathyDepth(aoi);

  var globathyFootprint = depth
    .mask()
    .gt(0);

  var overlapMask = waterMask
    .unmask(0)
    .gt(0)
    .and(globathyFootprint)
    .rename('overlap')
    .selfMask()
    .clip(aoi);

  var overlapAreaResult = overlapMask
    .multiply(ee.Image.pixelArea())
    .reduceRegion({
      reducer: ee.Reducer.sum(),
      geometry: aoi,
      scale: 30,
      maxPixels: 1e9,
      bestEffort: true
    });

  var overlapAreaM2 = ee.Number(
    ee.Algorithms.If(
      overlapAreaResult.get('overlap'),
      overlapAreaResult.get('overlap'),
      0
    )
  );

  return {
    mask: overlapMask,
    areaM2: overlapAreaM2,
    areaKm2: overlapAreaM2.divide(1e6)
  };
}


// -----------------------------------------------------------------------------
// Estimate storage from monthly SAR-GLOBathy overlap area.
//
// Improvements over nearest-neighbour matching:
// 1. Linearly interpolates between adjacent h-A-V points.
// 2. Explicitly caps areas above the maximum modeled area at full storage.
// 3. Explicitly caps areas below the minimum modeled area at the minimum state.
// 4. Retains area difference and interpolation status for quality control.
// -----------------------------------------------------------------------------

function estimateStorageFromArea(areaKm2, havCurve) {

  var observedArea = ee.Number(areaKm2);

  // Sort h-A-V curve by area.
  var maxFeature = ee.Feature(
    havCurve
      .sort('area_km2', false)
      .first()
  );

  var minFeature = ee.Feature(
    havCurve
      .sort('area_km2', true)
      .first()
  );

  var maxArea = ee.Number(
    maxFeature.get('area_km2')
  );

  var minArea = ee.Number(
    minFeature.get('area_km2')
  );


  // ---------------------------------------------------------------------------
  // CASE 1: SAR area exceeds maximum GLOBathy modeled area.
  // Treat reservoir as full within the GLOBathy model.
  // ---------------------------------------------------------------------------

  var fullStorageFeature =
    maxFeature.set({

      observed_area_km2:
        observedArea,

      area_difference_km2:
        observedArea
          .subtract(maxArea)
          .abs(),

      interpolation_status:
        'clamped_to_full'
    });


  // ---------------------------------------------------------------------------
  // CASE 2: SAR area is below minimum GLOBathy modeled area.
  // Clamp to the lowest modeled h-A-V state.
  // ---------------------------------------------------------------------------

  var minimumStorageFeature =
    minFeature.set({

      observed_area_km2:
        observedArea,

      area_difference_km2:
        observedArea
          .subtract(minArea)
          .abs(),

      interpolation_status:
        'clamped_to_minimum'
    });


  // ---------------------------------------------------------------------------
  // CASE 3: SAR area falls within the modeled h-A-V range.
  // Find the two h-A-V points that bracket the observed area.
  // ---------------------------------------------------------------------------

  var lowerCandidates =
    havCurve
      .filter(
        ee.Filter.lte(
          'area_km2',
          observedArea
        )
      )
      .sort(
        'area_km2',
        false
      );

  var upperCandidates =
    havCurve
      .filter(
        ee.Filter.gte(
          'area_km2',
          observedArea
        )
      )
      .sort(
        'area_km2',
        true
      );

  var lower = ee.Feature(
    lowerCandidates.first()
  );

  var upper = ee.Feature(
    upperCandidates.first()
  );

  var lowerArea = ee.Number(
    lower.get('area_km2')
  );

  var upperArea = ee.Number(
    upper.get('area_km2')
  );

  var areaRange =
    upperArea.subtract(lowerArea);


  // Interpolation fraction.
  var fraction = ee.Number(
    ee.Algorithms.If(

      areaRange.eq(0),

      0,

      observedArea
        .subtract(lowerArea)
        .divide(areaRange)
    )
  );


  // ---------------------------------------------------------------------------
  // Interpolate drawdown.
  // ---------------------------------------------------------------------------

  var interpolatedDrawdown =
    ee.Number(
      lower.get('drawdown_m')
    )
    .add(
      fraction.multiply(
        ee.Number(
          upper.get('drawdown_m')
        )
        .subtract(
          ee.Number(
            lower.get('drawdown_m')
          )
        )
      )
    );


  // ---------------------------------------------------------------------------
  // Interpolate relative water level.
  // ---------------------------------------------------------------------------

  var interpolatedRelativeLevel =
    ee.Number(
      lower.get('relative_level_m')
    )
    .add(
      fraction.multiply(
        ee.Number(
          upper.get('relative_level_m')
        )
        .subtract(
          ee.Number(
            lower.get('relative_level_m')
          )
        )
      )
    );


  // ---------------------------------------------------------------------------
  // Interpolate storage volume.
  // ---------------------------------------------------------------------------

  var interpolatedStorageM3 =
    ee.Number(
      lower.get('storage_m3')
    )
    .add(
      fraction.multiply(
        ee.Number(
          upper.get('storage_m3')
        )
        .subtract(
          ee.Number(
            lower.get('storage_m3')
          )
        )
      )
    );

  var interpolatedStorageMCM =
    interpolatedStorageM3
      .divide(1e6);


  // Construct interpolated h-A-V feature.
  var interpolatedFeature =
    ee.Feature(null, {

      observed_area_km2:
        observedArea,

      // For interpolation the matched area equals the observed area.
      area_km2:
        observedArea,

      drawdown_m:
        interpolatedDrawdown,

      relative_level_m:
        interpolatedRelativeLevel,

      storage_m3:
        interpolatedStorageM3,

      storage_mcm:
        interpolatedStorageMCM,

      // Exact match by interpolation.
      area_difference_km2:
        0,

      lower_hav_area_km2:
        lowerArea,

      upper_hav_area_km2:
        upperArea,

      interpolation_fraction:
        fraction,

      interpolation_status:
        'interpolated'
    });


  // ---------------------------------------------------------------------------
  // Select appropriate result.
  // ---------------------------------------------------------------------------

  return ee.Feature(

    ee.Algorithms.If(

      observedArea.gte(maxArea),

      fullStorageFeature,

      ee.Algorithms.If(

        observedArea.lte(minArea),

        minimumStorageFeature,

        interpolatedFeature
      )
    )
  );
}
// ----------------------------- SINGLE MONTH ----------------------------------

function runSelectedMonth() {

  statsPanel.clear();
  chartPanel.clear();

  var reservoir = selectedReservoir();

  if (!reservoir) {
    ui.notify(
      'Please select a reservoir.',
      'warning',
      3
    );
    return;
  }

  var year = parseInt(
    yearSelect.getValue(),
    10
  );

  var month = parseInt(
    monthSelect.getValue(),
    10
  );

  var reservoirName =
    standardReservoirName(
      reservoir.label
    );

  clearMapLayers();

  Map.centerObject(
    reservoir.geometry
  );

  // -----------------------------------------------------------------------
// FIGURE-QUALITY MAP DISPLAY
// -----------------------------------------------------------------------

// Keep AOI available, but hidden by default.
// The red boundary is useful for QA but visually too dominant for figures.
Map.addLayer(
  reservoir.geometry,
  {color: 'ffffff'},
  reservoirName + ' AOI',
  false
);

// Supporting JRC reference remains hidden by default.
addJRCReference(
  reservoir.geometry
);

// Retrieve GLOBathy image and statistics.

var bathy = runGLOBathy(
  reservoir.geometry
);

var result = processMonth(
  reservoir.geometry,
  year,
  month
);

// -----------------------------------------------------------------------
// 1. Sentinel-1 VV composite
// -----------------------------------------------------------------------

Map.addLayer(
  result.smoothed,
  S1_FIG_VIS,
  'FIGURE 1 - Sentinel-1 VV',
  true
);

// -----------------------------------------------------------------------
// 2. Sentinel-1-derived water mask over subdued SAR background
// -----------------------------------------------------------------------

var sarBackground = result.smoothed
  .clip(reservoir.geometry)
  .visualize({
    min: S1_FIG_VIS.min,
    max: S1_FIG_VIS.max,
    palette: S1_FIG_VIS.palette
  });

var waterOverlay = result.waterMask
  .selfMask()
  .clip(reservoir.geometry)
  .visualize(WATER_FIG_VIS);

var sarWaterComposite =
  sarBackground.blend(waterOverlay);

Map.addLayer(
  sarWaterComposite,
  {},
  'FIGURE 2 - SAR Water Mask',
  false
);

// -----------------------------------------------------------------------
// 3. Publication-style GLOBathy depth layer
// -----------------------------------------------------------------------

var figureDepth =
  getGlobathyDepth(
    reservoir.geometry
  );

Map.addLayer(
  figureDepth,
  GLOBATHY_VIS,
  'FIGURE 3 - GLOBathy Modeled Depth',
  false
);

// -----------------------------------------------------------------------
// Sentinel-1 water boundary for overlay on bathymetry
// -----------------------------------------------------------------------

var waterEdge =
  ee.Algorithms.CannyEdgeDetector(
    result.waterMask.unmask(0),
    0.5,
    1
  )
  .selfMask()
  .clip(reservoir.geometry);

Map.addLayer(
  waterEdge,
  {
    palette: ['ffffff']
  },
  'FIGURE 3 - SAR Water Boundary',
  false
);

  // Intersect monthly Sentinel-1 water with the valid GLOBathy footprint.
  var overlap = getSarGlobathyOverlap(
    result.waterMask,
    reservoir.geometry
  );

  // Percentage of total SAR-detected water area covered by GLOBathy
  var globathyCoveragePercentage = ee.Number(
    ee.Algorithms.If(
      result.areaKm2.gt(0),
      overlap.areaKm2
        .divide(result.areaKm2)
        .multiply(100),
      0
    )
  );

  Map.addLayer(
    overlap.mask,
    {palette: ['ffff00']},
    'SAR-GLOBathy Overlap',
    false
  );



  // Build the reservoir-specific GLOBathy h-A-V relationship.
  var havCurve = buildGlobathyHAVCurve(
    reservoir.geometry
  );

  // Interpolate monthly overlap area within the h-A-V relationship.
  var estimate = estimateStorageFromArea(
    overlap.areaKm2,
    havCurve
  );

// -----------------------------------------------------------------------
// Capacity scaling according to Eqs. (3)-(5) of the methodology.
// -----------------------------------------------------------------------

// Raw monthly storage obtained from the GLOBathy h-A-V relationship.
var globathyStorageMCM = ee.Number(
  estimate.get('storage_mcm')
);

// Maximum modeled GLOBathy storage.
var maxStorageMCM = ee.Number(
  havCurve.aggregate_max('storage_mcm')
);

// Published gross capacity converted from acre-ft to MCM.
var publishedCapacityMCM =
  getPublishedCapacityMCM(reservoirName);

// Eq. (3): reservoir-specific scaling coefficient.
var capacityScalingCoefficient =
  publishedCapacityMCM.divide(maxStorageMCM);

// Eq. (4): capacity-scaled monthly storage.
var capacityScaledStorageMCM =
  globathyStorageMCM.multiply(
    capacityScalingCoefficient
  );

// Eq. (5): storage as percentage of published capacity.
var storagePercentage =
  capacityScaledStorageMCM
    .divide(publishedCapacityMCM)
    .multiply(100);

estimate = estimate.set({
  max_storage_mcm:
    maxStorageMCM,

  published_capacity_mcm:
    publishedCapacityMCM,

  capacity_scaling_coefficient:
    capacityScalingCoefficient,

  capacity_scaled_storage_mcm:
    capacityScaledStorageMCM,

  storage_percentage:
    storagePercentage
});

// Combine all selected-month results so they are displayed
// in a consistent and logical order.
var selectedMonthOutput = ee.Dictionary({

  image_count:
    result.imageCount,

  total_sar_area_km2:
    result.areaKm2,

  storage_modeling_area_km2:
    overlap.areaKm2,

  globathy_coverage_percentage:
    globathyCoveragePercentage,

  matched_hav_area_km2:
    estimate.get('area_km2'),

  area_matching_difference_km2:
    estimate.get('area_difference_km2'),

  interpolation_status:
    estimate.get('interpolation_status'),

  globathy_mean_depth_m:
    bathy.stats.get('depth_m_mean'),

  globathy_max_depth_m:
    bathy.stats.get('depth_m_max'),

  estimated_drawdown_m:
    estimate.get('drawdown_m'),

  relative_level_m:
    estimate.get('relative_level_m'),

  globathy_storage_mcm:
    globathyStorageMCM,

  maximum_modeled_storage_mcm:
    maxStorageMCM,

  published_capacity_mcm:
    publishedCapacityMCM,

  capacity_scaling_coefficient:
    capacityScalingCoefficient,

  capacity_scaled_storage_mcm:
    capacityScaledStorageMCM,

  storage_percentage:
    storagePercentage
});
 
selectedMonthOutput.evaluate(function(values) {

  if (!values) {
    addStatRow(
      'Status',
      'Unable to calculate selected-month results'
    );
    return;
  }

  // 1. Sentinel-1 observations
  addStatRow(
    'Sentinel-1 acquisitions',
    Number(values.image_count || 0)
  );

  if (Number(values.image_count || 0) === 0) {
    addStatRow(
      'Status',
      'No Sentinel-1 imagery available'
    );
    return;
  }

  // 2. Water-area extraction
  addStatRow(
    'Total SAR water area (km²)',
    Number(
      values.total_sar_area_km2 || 0
    ).toFixed(3)
  );

  addStatRow(
    'Storage modeling area (km²)',
    Number(
      values.storage_modeling_area_km2 || 0
    ).toFixed(3)
  );

  addStatRow(
    'GLOBathy coverage of SAR area (%)',
    Number(
      values.globathy_coverage_percentage || 0
    ).toFixed(1)
  );

  // 3. Area matching
  addStatRow(
    'Matched h-A-V area (km²)',
    Number(
      values.matched_hav_area_km2 || 0
    ).toFixed(3)
  );

  addStatRow(
    'Area matching difference (km²)',
    Number(
      values.area_matching_difference_km2 || 0
    ).toFixed(3)
  );

  addStatRow(
    'h-A-V matching method',
    values.interpolation_status || 'N/A'
  );

  // 4. GLOBathy reservoir characteristics
  addStatRow(
    'GLOBathy mean depth (m)',
    Number(
      values.globathy_mean_depth_m || 0
    ).toFixed(2)
  );

  addStatRow(
    'GLOBathy max depth (m)',
    Number(
      values.globathy_max_depth_m || 0
    ).toFixed(2)
  );

  // 5. Modeled level and storage
  addStatRow(
    'Estimated drawdown (m)',
    Number(
      values.estimated_drawdown_m || 0
    ).toFixed(2)
  );

  addStatRow(
    'Modeled relative water level (m)',
    Number(
      values.relative_level_m || 0
    ).toFixed(2)
  );

  addStatRow(
  'GLOBathy-modeled storage (MCM)',
  Number(
    values.globathy_storage_mcm || 0
  ).toFixed(3)
  );

  addStatRow(
    'Maximum GLOBathy storage (MCM)',
    Number(
      values.maximum_modeled_storage_mcm || 0
    ).toFixed(3)
  );
  
  addStatRow(
    'Published gross capacity (MCM)',
    Number(
      values.published_capacity_mcm || 0
    ).toFixed(3)
  );
  
  addStatRow(
    'Capacity scaling coefficient',
    Number(
      values.capacity_scaling_coefficient || 0
    ).toFixed(3)
  );
  
  addStatRow(
    'Capacity-scaled storage (MCM)',
    Number(
      values.capacity_scaled_storage_mcm || 0
    ).toFixed(3)
  );
  
  addStatRow(
    'Storage (% of published capacity)',
    Number(
      values.storage_percentage || 0
    ).toFixed(1)
  );

  // 6. External reference
  var reference =
    REFERENCE_CAPACITY_AF[
      reservoirName
    ];

  if (reference !== undefined) {
    addStatRow(
      'Published capacity (acre-ft)',
      reference.toLocaleString()
    );
  }
}); 
 
}

// ----------------------- PUBLICATION FIGURE EXPORTS --------------------------

function exportFigureRasters() {

  statsPanel.clear();
  chartPanel.clear();

  // ---------------------------------------------------------
  // Read selected reservoir
  // ---------------------------------------------------------

  var reservoir = selectedReservoir();

  if (!reservoir) {
    ui.notify(
      'Please select a reservoir.',
      'warning',
      3
    );
    return;
  }

  // ---------------------------------------------------------
  // Read selected year and month
  // ---------------------------------------------------------

  var year = parseInt(
    yearSelect.getValue(),
    10
  );

  var month = parseInt(
    monthSelect.getValue(),
    10
  );

  var reservoirName =
    standardReservoirName(
      reservoir.label
    );

  // Safe filename version
  var safeName =
    reservoirName
      .replace(/\s+/g, '_');

  // Two-digit month for filenames
  var monthString =
    month < 10
      ? '0' + month
      : String(month);

  var dateTag =
    year + '_' + monthString;

  // ---------------------------------------------------------
  // Run exactly the same monthly processing used by the model
  // ---------------------------------------------------------

  var result = processMonth(
    reservoir.geometry,
    year,
    month
  );

  // ---------------------------------------------------------
  // OUTPUT 1:
  // Preprocessed Sentinel-1 VV composite
  //
  // This is the monthly median composite after the same
  // 30 m focal-mean filtering used before water classification.
  // Values remain in dB.
  // ---------------------------------------------------------

  var sentinel1Export =
    result.smoothed
      .rename('VV_dB')
      .clip(reservoir.geometry);

  Export.image.toDrive({

    image:
      sentinel1Export,

    description:
      safeName +
      '_S1_VV_' +
      dateTag,

    fileNamePrefix:
      safeName +
      '_S1_VV_' +
      dateTag,

    folder:
      'Reservoir_Figure_Rasters',

    region:
      reservoir.geometry.bounds(),

    crs:
      FIGURE_EXPORT_CRS,

    scale:
      10,

    maxPixels:
      1e10,

    fileFormat:
      'GeoTIFF',

    formatOptions: {
      cloudOptimized: true
    }
  });


  // ---------------------------------------------------------
  // OUTPUT 2:
  // Binary Sentinel-1-derived water mask
  //
  // 1 = detected water
  // 0 = non-water
  // ---------------------------------------------------------

  var waterMaskExport =
    result.waterMask
      .unmask(0)
      .rename('water')
      .toByte()
      .clip(reservoir.geometry);

  Export.image.toDrive({

    image:
      waterMaskExport,

    description:
      safeName +
      '_SAR_Water_Mask_' +
      dateTag,

    fileNamePrefix:
      safeName +
      '_SAR_Water_Mask_' +
      dateTag,

    folder:
      'Reservoir_Figure_Rasters',

    region:
      reservoir.geometry.bounds(),

    crs:
      FIGURE_EXPORT_CRS,

    scale:
      10,

    maxPixels:
      1e10,

    fileFormat:
      'GeoTIFF',

    formatOptions: {
      cloudOptimized: true
    }
  });


  // ---------------------------------------------------------
  // OUTPUT 3:
  // Raw GLOBathy modeled depth
  //
  // Positive depth values only.
  // Units = meters.
  // Native modeling resolution = 30 m.
  // ---------------------------------------------------------

  var globathyExport =
    getGlobathyDepth(
      reservoir.geometry
    )
    .rename('depth_m');

  Export.image.toDrive({

    image:
      globathyExport,

    description:
      safeName +
      '_GLOBathy_Depth',

    fileNamePrefix:
      safeName +
      '_GLOBathy_Depth',

    folder:
      'Reservoir_Figure_Rasters',

    region:
      reservoir.geometry.bounds(),

    crs:
      FIGURE_EXPORT_CRS,

    scale:
      30,

    maxPixels:
      1e10,

    fileFormat:
      'GeoTIFF',

    formatOptions: {
      cloudOptimized: true
    }
  });


  // ---------------------------------------------------------
  // UI confirmation
  // ---------------------------------------------------------

  addStatRow(
    'Figure raster exports',
    '3 tasks added'
  );

  addStatRow(
    'Reservoir',
    reservoirName
  );

  addStatRow(
    'Analysis month',
    dateTag
  );

  addStatRow(
    'Export folder',
    'Reservoir_Figure_Rasters'
  );

  addStatRow(
    'Sentinel-1 VV',
    '10 m GeoTIFF'
  );

  addStatRow(
    'SAR water mask',
    '10 m binary GeoTIFF'
  );

  addStatRow(
    'GLOBathy depth',
    '30 m GeoTIFF'
  );
}

// ----------------------- ANNUAL AREA AND STORAGE SERIES ----------------------

function annualStorageFeatures(
  aoi,
  reservoirName,
  year,
  havCurve
) {

  year = ee.Number(year);

  // Maximum storage represented by the GLOBathy h-A-V model.
  var maxStorageMCM = ee.Number(
    havCurve.aggregate_max('storage_mcm')
  );

  // Published gross capacity converted to MCM.
  var publishedCapacityMCM =
    getPublishedCapacityMCM(reservoirName);

  // Eq. (3): reservoir-specific capacity scaling coefficient.
  var capacityScalingCoefficient =
    publishedCapacityMCM.divide(
      maxStorageMCM
    );

  return ee.FeatureCollection(

    ee.List.sequence(1, 12).map(function(month) {

      month = ee.Number(month);

      // -------------------------------------------------
      // Sentinel-1 monthly processing
      // -------------------------------------------------

      var result = processMonth(
        aoi,
        year,
        month
      );

      var hasImages =
        result.imageCount.gt(0);

      // -------------------------------------------------
      // GLOBathy overlap
      // -------------------------------------------------

      var overlap =
        getSarGlobathyOverlap(
          result.waterMask,
          aoi
        );

      var globathyCoveragePercentage =
        ee.Number(
          ee.Algorithms.If(
            result.areaKm2.gt(0),

            overlap.areaKm2
              .divide(result.areaKm2)
              .multiply(100),

            0
          )
        );

      // -------------------------------------------------
      // h-A-V interpolation
      // -------------------------------------------------

      var estimate =
        estimateStorageFromArea(
          overlap.areaKm2,
          havCurve
        );

      var globathyStorageMCM =
        ee.Number(
          estimate.get('storage_mcm')
        );

      // -------------------------------------------------
      // Capacity scaling
      // -------------------------------------------------

      // Eq. (4)
      var capacityScaledStorageMCM =
        globathyStorageMCM
          .multiply(
            capacityScalingCoefficient
          );

      // Eq. (5)
      var storagePercentage =
        ee.Number(
          ee.Algorithms.If(
            publishedCapacityMCM.gt(0),

            capacityScaledStorageMCM
              .divide(
                publishedCapacityMCM
              )
              .multiply(100),

            0
          )
        );

      // -------------------------------------------------
      // Date
      // -------------------------------------------------

      var date = ee.Date.fromYMD(
        year,
        month,
        1
      );

      // -------------------------------------------------
      // Monthly output feature
      // -------------------------------------------------

      return ee.Feature(null, {

        reservoir:
          reservoirName,

        year:
          year,

        month:
          month,

        month_name:
          date.format('MMM'),

        date:
          date.format('YYYY-MM-dd'),

        image_count:
          result.imageCount,

        // Sentinel-1 surface-water result
        total_sar_area_km2:
          result.areaKm2,

        // Area used for storage modeling
        storage_modeling_area_km2:
          overlap.areaKm2,

        globathy_coverage_percentage:
          globathyCoveragePercentage,

        // h-A-V interpolation diagnostics
        matched_hav_area_km2:
          ee.Algorithms.If(
            hasImages,
            estimate.get('area_km2'),
            null
          ),

        area_matching_difference_km2:
          ee.Algorithms.If(
            hasImages,
            estimate.get(
              'area_difference_km2'
            ),
            null
          ),

        interpolation_status:
          ee.Algorithms.If(
            hasImages,
            estimate.get('interpolation_status'),
            null
          ),
        
        hav_lower_area_km2:
          ee.Algorithms.If(
            hasImages,
            estimate.get('lower_hav_area_km2'),
            null
          ),
        
        hav_upper_area_km2:
          ee.Algorithms.If(
            hasImages,
            estimate.get('upper_hav_area_km2'),
            null
          ),
        
        interpolation_fraction:
          ee.Algorithms.If(
            hasImages,
            estimate.get('interpolation_fraction'),
            null
        ),

        estimated_drawdown_m:
          ee.Algorithms.If(
            hasImages,
            estimate.get('drawdown_m'),
            null
          ),

        modeled_relative_water_level_m:
          ee.Algorithms.If(
            hasImages,
            estimate.get(
              'relative_level_m'
            ),
            null
          ),

        // Raw GLOBathy result
        globathy_storage_mcm:
          ee.Algorithms.If(
            hasImages,
            globathyStorageMCM,
            null
          ),

        maximum_globathy_storage_mcm:
          maxStorageMCM,

        // Capacity-scaling parameters
        published_capacity_mcm:
          publishedCapacityMCM,

        capacity_scaling_coefficient:
          capacityScalingCoefficient,

        // Final storage result
        capacity_scaled_storage_mcm:
          ee.Algorithms.If(
            hasImages,
            capacityScaledStorageMCM,
            null
          ),

        storage_percentage:
          ee.Algorithms.If(
            hasImages,
            storagePercentage,
            null
          ),

        // Processing parameters
        threshold_db:
          S1_THRESH_DB,

        slope_limit_deg:
          SLOPE_MAX_DEG,

        orbit_pass:
          ORBIT_PASS
          
      });

    })
  );
}

function runAnnualSeries() {

  statsPanel.clear();
  chartPanel.clear();

  var reservoir = selectedReservoir();

  if (!reservoir) {
    ui.notify(
      'Please select a reservoir.',
      'warning',
      3
    );
    return;
  }

  var year = parseInt(
    yearSelect.getValue(),
    10
  );

  var reservoirName =
    standardReservoirName(
      reservoir.label
    );

  // Build one reservoir-specific GLOBathy h-A-V curve.
  var havCurve = buildGlobathyHAVCurve(
    reservoir.geometry
  );

  // Generate monthly area and storage estimates.
  var monthlyResults = annualStorageFeatures(
    reservoir.geometry,
    reservoirName,
    year,
    havCurve
  );

  print(
    reservoirName +
    ' monthly area and storage results ' +
    year,
    monthlyResults
  );

  // ---------------- Water-area chart ----------------

  var areaChart =
    ui.Chart.feature.byFeature({
      features:
        monthlyResults.sort('month'),

      xProperty: 'month_name',

      yProperties: [
        'total_sar_area_km2'
      ]
    })
    .setChartType('LineChart')
    .setOptions({

      title:
        reservoirName +
        ' Monthly Water Area (' +
        year +
        ')',

      hAxis: {
        title: 'Month'
      },

      vAxis: {
        title: 'Water Area (km²)'
      },

      lineWidth: 2,
      pointSize: 4,

      legend: {
        position: 'none'
      }
    });

  chartPanel.add(areaChart);

  // ---------------- Storage chart ----------------

  var storageChart =
  ui.Chart.feature.byFeature({

    features:
      monthlyResults.sort('month'),

    xProperty:
      'month_name',

    yProperties: [
      'capacity_scaled_storage_mcm'
    ]
  })
  .setChartType('LineChart')
  .setOptions({

    title:
      reservoirName +
      ' Monthly Estimated Storage (' +
      year +
      ')',

    hAxis: {
      title: 'Month'
    },

    vAxis: {
      title: 'Capacity-Scaled Storage (MCM)'
    },

    lineWidth: 2,
    pointSize: 4,

    legend: {
      position: 'none'
    }
  });

chartPanel.add(storageChart);

  // ---------------- Storage-percentage chart ----------------

  var percentageChart =
  ui.Chart.feature.byFeature({

    features:
      monthlyResults.sort('month'),

    xProperty:
      'month_name',

    yProperties: [
      'storage_percentage'
    ]
  })
  .setChartType('LineChart')
  .setOptions({

    title:
      reservoirName +
      ' Monthly Storage Percentage (' +
      year +
      ')',

    hAxis: {
      title: 'Month'
    },

    vAxis: {
      title: 'Published Capacity (%)',
      viewWindow: {
        min: 0,
        max: 100
      }
    },

    lineWidth: 2,
    pointSize: 4,

    legend: {
      position: 'none'
    }
  });

chartPanel.add(percentageChart);

  // ---------------- CSV export ----------------

  Export.table.toDrive({

    collection: monthlyResults,

    description:
      reservoirName
        .replace(/\s+/g, '_') +
      '_Monthly_Area_Storage_' +
      year,

    fileNamePrefix:
      reservoirName
        .replace(/\s+/g, '_') +
      '_Monthly_Area_Storage_' +
      year,

    fileFormat: 'CSV'
  });

  addStatRow(
    'Annual area-storage series',
    'Generated'
  );

  addStatRow(
    'CSV export',
    'Added to Tasks'
  );
}

// ----------------------------- INITIAL MAP -----------------------------------

Map.setControlVisibility({
  zoomControl: true
});

Map.setOptions('SATELLITE');

Map.setCenter(
  73.68633,
  33.22469,
  8
);


print('GLOBathy image:', globathy);
print('GLOBathy band names:', globathy.bandNames());
print('GLOBathy projection:', globathy.projection());