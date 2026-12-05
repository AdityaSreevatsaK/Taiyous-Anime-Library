import {test} from 'node:test';
import assert from 'node:assert/strict';
import {linkedSeasonCounts} from './season-counts.mjs';
test('counts linked provider episodes without guessing or modifying tracking',()=>{
 const show={id:7,type:'Animation',_embedded:{episodes:[{id:1,season:2},{id:2,season:1},{id:3,season:1}]}};
 assert.deepEqual(linkedSeasonCounts(show,7),{listedEpisodeCount:3,seasonCounts:[{season:1,episodes:2},{season:2,episodes:1}]});
 assert.equal(linkedSeasonCounts(show,8),undefined);
 assert.equal(linkedSeasonCounts({...show,_embedded:{episodes:[{id:1,season:1},{id:1,season:2}]}},7),undefined);
 assert.equal(linkedSeasonCounts({...show,_embedded:{episodes:[]}},7),undefined);
});
