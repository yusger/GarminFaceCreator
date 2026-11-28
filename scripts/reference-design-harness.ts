import {projectForDevice,deviceKey} from "../frontend/src/multiDevice";
import {loadReferencePackage} from "../frontend/src/builtins";
import {referenceAttributions} from "../frontend/src/attribution";
import {inspectReadability} from "../frontend/src/readability";
import {captureWatchface} from "../frontend/src/watchfaceCapture";
import {resolveControls,setControl} from "../frontend/src/projectControls";
import {conditionVisible} from "../frontend/src/visibility";
Object.assign(window,{gfcReferenceDesign:{projectForDevice,deviceKey,loadReferencePackage,referenceAttributions,inspectReadability,captureWatchface,resolveControls,setControl,conditionVisible}});
