# Sentinel-1 and GLOBathy Reservoir Storage Estimation

Google Earth Engine (GEE) workflow for estimating monthly reservoir surface-water area and capacity-scaled storage using Sentinel-1 SAR and GLOBathy modeled bathymetry.

The workflow was developed for Khanpur Reservoir, Rawal Lake, and Simly Reservoir in northern Pakistan for 2024–2025.

## Method

The script performs:

1. Sentinel-1 GRD filtering (IW, VV, ascending orbit)
2. Monthly median compositing
3. 30 m focal-mean speckle reduction
4. Terrain masking using SRTM slope < 10°
5. SAR water extraction using an empirical VV threshold of -16 dB
6. Monthly water-area calculation
7. Intersection of SAR-derived water extent with the GLOBathy bathymetric footprint
8. Generation of reservoir-specific head-area-volume (h-A-V) relationships at 0.5 m drawdown intervals
9. Linear interpolation of monthly storage from the h-A-V relationship
10. Scaling of modeled storage using published gross reservoir capacities
11. Generation and export of monthly and annual storage results

## Data

The workflow uses publicly available datasets:

- Sentinel-1 GRD (`COPERNICUS/S1_GRD`)
- SRTM DEM (`USGS/SRTMGL1_003`)
- JRC Global Surface Water (`JRC/GSW1_4/GlobalSurfaceWater`)
- Sentinel-2 surface reflectance (optional supporting comparison)
- GLOBathy modeled bathymetry (`projects/sat-io/open-datasets/GLOBathy/GLOBathy_bathymetry`)

Reservoir AOIs are supplied through a Google Earth Engine FeatureCollection. Users should replace the `AOI_ASSET` variable in the script with the path to their own reservoir AOI asset if the supplied AOI dataset is not accessible.

## Running the Script

1. Open the Google Earth Engine Code Editor.
2. Copy or import `SAR_Water_GEE_Script.js`.
3. Set `AOI_ASSET` to the required reservoir FeatureCollection.
4. Run the script.
5. Select a reservoir, year, and month.
6. Use:
   - **Run Selected Month** for detailed monthly results
   - **Generate Annual Time Series** for monthly area/storage series and CSV export
   - **Export Figure Rasters** for Sentinel-1 VV, SAR water-mask, and GLOBathy GeoTIFF exports

## Notes

The default parameters used in the associated study are:

- Sentinel-1 VV threshold: `-16 dB`
- Maximum terrain slope: `10°`
- Focal-mean radius: `30 m`
- Orbit pass: `ASCENDING`
- h-A-V drawdown interval: `0.5 m`

Published reservoir capacities used for capacity scaling are defined in `REFERENCE_CAPACITY_AF`.

## Citation

If using this workflow, please cite the associated manuscript once published.

## Contact

For questions regarding the workflow, please contact the corresponding author of the associated study.
