import test from "node:test"; import assert from "node:assert/strict";
import { leerEstaciones } from "../supabase/functions/_comun/gasolina.ts";
test("une lugar y precio, y quita lo imposible", () => {
  const L = leerEstaciones(`<places><place place_id="1"><name>UNO &amp; DOS</name><cre_id>x</cre_id><location><x>-99.1</x><y>19.4</y></location></place><place place_id="2"><name>MAL</name><location><x>0</x><y>0</y></location></place><place place_id="3"><name>SIN PRECIO</name><location><x>-99</x><y>19</y></location></place><place place_id="4"><name>CENTAVO</name><location><x>-99</x><y>19</y></location></place></places>`,
    `<places><place place_id="1"><gas_price type="regular">23.4</gas_price></place><place place_id="1"><gas_price type="premium">27.9</gas_price></place><place place_id="2"><gas_price type="regular">23</gas_price></place><place place_id="4"><gas_price type="regular">0.01</gas_price></place></places>`);
  assert.deepEqual(L, [{ id: 1, n: "UNO & DOS", lat: 19.4, lon: -99.1, r: 23.4, p: 27.9, d: null }]);
});
