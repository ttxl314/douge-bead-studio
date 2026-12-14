// SPDX-License-Identifier: MIT
const fs=require('fs');
const hw=JSON.parse(fs.readFileSync('_research/e2e-out/cat-hardware.json','utf8'));
console.log('top keys:', Object.keys(hw));
console.log('coord0:', JSON.stringify(hw.coords[0]));
console.log('bom keys:', hw.bom && Object.keys(hw.bom));
console.log('bom summary:', JSON.stringify(hw.bom && hw.bom.summary));
console.log('bom sample:', JSON.stringify(hw.bom && hw.bom.rows && hw.bom.rows[0]));
console.log('placement:', JSON.stringify(hw.placement));
console.log('schema:', hw.schema, hw.checksum);
