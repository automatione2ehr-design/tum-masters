# Everest from real data

Builds a 4 second aerial shot of Everest, Lhotse and Makalu for Blender 5.3. Nothing here is
shared with the games.

    pip install bpy numpy scipy numba rasterio pyproj pillow
    python fetch.py                                        # elevation and satellite bands
    python prep.py hero && python prep.py mid              # erosion, rock beds and snow
    python build.py save=$PWD/everest-real.blend norender=1

For the whole skyline, from Cho Oyu to Makalu with a horizon out to Kangchenjunga:

    python prep.py ring && python prep.py gokyo && python prep.py ama && python prep.py everest
    python skyline.py save=$PWD/everest-skyline.blend norender=1
    python skyline.py sunset=1 save=$PWD/everest-skyline-sunset.blend norender=1

The large shapes, peak positions and snow cover are measured. Detail finer than about 30 m
(gullies, ledges, crags) is simulated, and so are the clouds and the wind plumes.

- Copernicus DEM GLO-30 Public. Produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and
  (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union
  and ESA; all rights reserved.
- Contains modified Copernicus Sentinel data (2024). Sentinel-2A L2A, 17 November 2024.
