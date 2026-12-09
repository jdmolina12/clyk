import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {validIPN} from '../lib/yappy.mjs';
test('Yappy IPN authenticates exact domain, order and status',()=>{
 const domain='https://example.com',key='synthetic-test-key',secret=Buffer.from(key+'.metadata').toString('base64');
 const q={orderId:'abc123',status:'E',domain};q.hash=createHmac('sha256',key).update(q.orderId+q.status+q.domain).digest('hex');
 assert.equal(validIPN(q,domain,secret),true);
 for(const bad of [{...q,status:'C'},{...q,orderId:'other'},{...q,domain:'https://other.example'},{...q,hash:'00'.repeat(32)},{...q,hash:[q.hash]},{...q,status:'unknown'}])assert.equal(validIPN(bad,domain,secret),false);
});
