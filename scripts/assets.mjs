import {copyFileSync,mkdirSync} from 'node:fs';
const vendor='public/vendor/';
mkdirSync(vendor,{recursive:true});
for(const file of ['maplibre-gl.mjs','maplibre-gl-shared.mjs','maplibre-gl-worker.mjs','maplibre-gl.css'])
 copyFileSync('node_modules/maplibre-gl/dist/'+file,'public/web/web-assets/maplibre/'+file);
for(const file of ['index.js','helpers.js'])copyFileSync('node_modules/altcha-lib/dist/esm/v1/'+file,vendor+file);
copyFileSync('node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js',vendor+'passkeys.js');
copyFileSync('node_modules/@simplewebauthn/browser/LICENSE.md',vendor+'webauthn-license.txt');
copyFileSync('node_modules/altcha-lib/LICENSE.txt',vendor+'altcha-license.txt');
