import {mock} from 'bun:test';
import assert from 'node:assert/strict';
mock.module('expo-file-system',()=>({File:class{delete(){}},Directory:class{create(){} list(){return [];}},Paths:{document:{uri:'file:///docs/'}}}));
mock.module('expo-image-manipulator',()=>({ImageManipulator:{},SaveFormat:{}}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('unused')}));
mock.module('../../src/raw/raw-files',()=>({removeUnusedNegatives:()=>assert.fail('unused')}));
