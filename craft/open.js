// Private hand-off: /craft?spaceId=<uuid>&documentId=<uuid> (or &blockId=<uuid>)
// opens the native Craft app via craftdocs://. Unlisted; not linked from anywhere.
//
// Rules:
// - spaceId and exactly ONE of documentId / blockId, each a strict UUID.
//   Both present, a repeated parameter, or anything else that does not
//   match = invalid: the page stays "Not found" and nothing redirects.
// - URLs are built only from the validated values, and set through DOM
//   properties. The IDs go nowhere except the craftdocs:// URL and the
//   docs.craft.do fallback link: no logging, no storage, no requests.
(function () {
  'use strict';

  var UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

  function one(params, name) {
    var all = params.getAll(name);
    if (all.length === 0) return null;
    if (all.length > 1 || !UUID.test(all[0])) return false;
    return all[0];
  }

  var params;
  try { params = new URLSearchParams(window.location.search); } catch (_) { return; }

  var spaceId = one(params, 'spaceId');
  var documentId = one(params, 'documentId');
  var blockId = one(params, 'blockId');

  if (!spaceId) return;                          // missing or invalid
  if (documentId === false || blockId === false) return;
  if (!documentId === !blockId) return;          // need exactly one of the two

  var key = documentId ? 'documentId' : 'blockId';
  var id = documentId || blockId;

  var app = 'craftdocs://open?spaceId=' + encodeURIComponent(spaceId) +
            '&' + key + '=' + encodeURIComponent(id);
  var web = 'https://docs.craft.do/editor/d/' + encodeURIComponent(spaceId) +
            '/' + encodeURIComponent(id);

  var open = document.getElementById('open');
  var webLink = document.getElementById('web');
  open.href = app;
  webLink.href = web;
  document.getElementById('nf').hidden = true;
  open.hidden = false;
  webLink.hidden = false;

  window.location.replace(app);
})();
