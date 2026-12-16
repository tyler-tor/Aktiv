import { createSlice } from '@reduxjs/toolkit';
import { csrfFetch } from './csrf';
const routesSlice = createSlice({
    name: 'routes',
    initialState: { currentRoute: null, routes: null },
    reducers: {
        // Loading all routes replaces the list and clears currentRoute.
        // The home map loads the list without paths (`polyline`); a path
        // already in the store is kept when the route has not changed since,
        // so going Routes -> Map -> Routes does not drop the drawn paths.
        getRoutes(state, action) {
            const previous = state.routes || {};
            state.currentRoute = null;
            state.routes = {};
            action.payload.forEach((route) => {
                const old = previous[route.id];
                const keepPath = !('polyline' in route) && old && 'polyline' in old
                    && old.updatedAt === route.updatedAt;
                state.routes[route.id] = keepPath
                    ? { ...route, polyline: old.polyline, polylinePrecision: old.polylinePrecision }
                    : route;
            });
        },
        getCurrentRouteAction(state, action) {
            state.currentRoute = action.payload;
        },
        // add/update/delete only touch the list once it has been loaded
        // (routes is null until then). A page that needs the list loads it
        // from the server, which already includes the change. Without this,
        // saving a route on a freshly opened page crashed ("Cannot set
        // properties of null") and the form stayed on "Saving...".
        addRouteAction(state, action) {
            if (state.routes) state.routes[action.payload.id] = action.payload;
        },
        updateRouteAction(state, action) {
            state.currentRoute = action.payload;
            if (state.routes) state.routes[action.payload.id] = action.payload;
        },
        deleteRouteAction(state, action) {
            if (state.routes) delete state.routes[action.payload];
        },
    },
});

const { getRoutes, getCurrentRouteAction, addRouteAction, updateRouteAction, deleteRouteAction } = routesSlice.actions;

export const getCurrentRoute = (routeId) => async (dispatch) => {
    const res = await csrfFetch(`/api/routes/${routeId}`)

    if (res.ok) {
        const data = await res.json();
        dispatch(getCurrentRouteAction(data))
        return data
    }
}

// withPaths: also fetch each route's stored path, for pages that draw the
// routes (the Routes page). The home map only needs markers, so it leaves
// them out and gets a much smaller answer.
export const getAllRoutes = ({ withPaths = false } = {}) => async (dispatch) => {
    const response = await csrfFetch(withPaths ? '/api/routes/?paths=1' : '/api/routes/');

    if (response.ok) {
        const data = await response.json();
        dispatch(getRoutes(data.routes));
        return data
    };
    return response
}

export const addRoute = (route) => async (dispatch) => {
    const response = await csrfFetch('/api/routes/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            ...route
        })
    });
    if (response.ok) {
        const newRoute = await response.json();
        dispatch(addRouteAction(newRoute));
    } else if (response.status < 500) {
        const data = await response.json();
        if (data.errors) {
            return data.errors;
        }
    } else {
        return ['An error occurred. Please try again.'];
    }
}

export const updateRoute = (route) => async (dispatch) => {
    const response = await csrfFetch(`/api/routes/${route.id}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            title: route.title,
            description: route.description,
            start_lat: route.start_lat,
            start_lng: route.start_lng,
            end_lat: route.end_lat,
            end_lng: route.end_lng,
            waypoints: route.waypoints,
            traveling_mode: route.traveling_mode,
            distance_m: route.distance_m,
            duration_s: route.duration_s,
            image_url: route.image_url
        })
    });
    if (response.ok) {
        const update = await response.json();
        dispatch(updateRouteAction(update));
    } else if (response.status < 500) {
        const data = await response.json();

        if (data.errors) {
            return data.errors
        };
    } else {
        return ['An error occurred. Please try again.'];
    }
};

export const deleteRoute = (id) => async (disptch) => {
    const response = await csrfFetch(`/api/routes/${id}`, {
        method: 'DELETE'
    });

    if (response.ok) {
        await response.json();
        disptch(deleteRouteAction(id));
    };
    return response
}


export default routesSlice.reducer;
