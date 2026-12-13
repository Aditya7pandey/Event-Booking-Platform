/* eslint-disable react-refresh/only-export-components */
import { render } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

import App from "../App";

/**
 * Renders the whole application at a given route. Tests never import pages
 * directly, so the page structure stays free to change.
 *
 * `App` must not create its own router; `main.tsx` owns the browser router.
 */
function LocationProbe() {
  const location = useLocation();

  return <div data-testid="location">{location.pathname}</div>;
}

export function renderApp(route = "/") {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  );
}
