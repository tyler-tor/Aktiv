// Colours that JavaScript needs: Mapbox paints map layers (the route line) on
// a WebGL canvas, so it cannot read the CSS variables in styles/tokens.css.
// Keep in sync with tokens.css (light theme; the Outdoors map style is light).
export const MAP_COLORS = {
    route: '#3B2FD9',      // --accent
    routeCasing: '#FFFFFF',
    start: '#3B2FD9',
    end: '#14103F',        // --text
};
