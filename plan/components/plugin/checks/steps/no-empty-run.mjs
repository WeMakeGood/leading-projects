// Cucumber exits 0 when a feature file is missing or holds no scenario, even with --strict.
// This fails any run in which no scenario ran.
import { Before, AfterAll } from '@cucumber/cucumber';

let scenarios = 0;
Before(function () { scenarios++; });
AfterAll(function () {
  if (!scenarios) throw new Error('no scenario ran: the feature file is missing or holds none');
});
