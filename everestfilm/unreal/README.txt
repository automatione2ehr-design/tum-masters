EVEREST FOR UNREAL ENGINE 5

You need a Windows PC with Unreal Engine 5.4 or later, 16 GB of memory (32 is
better) and about 20 GB of free disk space.

1. Extract every zip into the same folder, so all the .glb files end up in
   Everest\Import beside setup_everest.py.
2. Double-click Everest.uproject. If it asks for a version, choose yours.
3. Tools > Execute Python Script, and pick Import\setup_everest.py.
   Importing takes several minutes and Unreal will look frozen. Leave it.
4. A message says what worked. Open Content > Everest > Flight or Sweep, and
   press play in the Sequencer window.

To save a video: in Sequencer, click the clapperboard, choose Movie Render
Queue, and press Render (Local).

To change the time of day: select Sun, hold Ctrl+L and move the mouse.
To change the clouds: select Cloud sea, then Layer Bottom Altitude and Layer
Height. To hide them, click the eye beside it in the Outliner.

If a step failed: Window > Output Log, search for [Everest], and send the red lines.

CREDIT, needed if you publish pictures or video
Contains modified Copernicus Sentinel data (2024). Produced using Copernicus
WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH
2014-2018, provided under COPERNICUS by the European Union and ESA; all rights
reserved.
