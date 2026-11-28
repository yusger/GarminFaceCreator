import * as drafts from "../../src/designDrafts";
import {layoutTemplates} from "../../src/layoutTemplates";
import * as intent from "../../src/layoutIntent";
import {validateProject} from "../../src/domain";
import {localGenerate} from "../../src/localGenerator";
import {measuredDesignLayout} from "../../src/designLayout";
import {crossesScreen} from "../../src/bounds";
(window as any).gfcIntent={...intent,...drafts,layoutTemplates,measuredDesignLayout,validateProject,localGenerate,crossesScreen};
