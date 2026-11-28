import * as intent from "../../src/layoutIntent";
import {validateProject} from "../../src/domain";
import {localGenerate} from "../../src/localGenerator";
import {measuredDesignLayout} from "../../src/designLayout";
import {crossesScreen} from "../../src/bounds";
(window as any).gfcIntent={...intent,measuredDesignLayout,validateProject,localGenerate,crossesScreen};
