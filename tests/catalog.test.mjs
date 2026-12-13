import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogEntries} from '../lib/services.mjs';

test('the public catalog keeps listed businesses outside the reservable services response', () => {
  const business = (id, status, verified) => [id, '', id, '', 'wash', 'Panamá Oeste',
    'Chame', 'Dirección', 8.5454697, -79.9142631, 50766410668, '', '', '', '', status, verified];
  const service = (id, businessId, price, duration, status) =>
    [id, businessId, 'wash', id, '', price, 'USD', duration, '', status];
  const {services, directory} = catalogEntries(
    [business('approved', 'active', true), business('directory', 'listed', false),
      business('pending', 'pending', false)],
    [['wash', 'Lavado', 'car-wash', '', '', '', 'active']],
    [service('previous', 'approved', '500.00', '120', 'active'),
      service('estimate', 'directory', 4, '', 'listed'),
      service('ask', 'directory', '', '', 'listed'),
      service('bad-active', 'directory', 5, 60, 'active'),
      service('pending-listed', 'pending', 5, 60, 'listed')],
  );
  assert.deepEqual(services.map(item => [item.id, item.price]), [['previous', 500]]);
  assert.equal(directory.length, 1);
  assert.deepEqual(directory[0].coordinates, [8.5454697, -79.9142631]);
  assert.equal(directory[0].phone, '50766410668');
  assert.deepEqual(directory[0].services.map(item => [item.id, item.price]),
    [['estimate', 4], ['ask', null]]);
});
