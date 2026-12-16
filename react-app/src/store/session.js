import { createSlice } from '@reduxjs/toolkit';
import { csrfFetch } from './csrf';
// Redux Toolkit slice: createSlice generates the action creators
// (setUser, removeUser) and the reducer. Reducers may "mutate" state; Immer
// turns that into an immutable update.
const sessionSlice = createSlice({
  name: 'session',
  initialState: { user: null },
  reducers: {
    setUser(state, action) {
      state.user = action.payload;
    },
    removeUser(state) {
      state.user = null;
    },
  },
});

const { setUser, removeUser } = sessionSlice.actions;

export const authenticate = () => async (dispatch) => {
  const response = await csrfFetch('/api/auth/', {
    headers: {
      'Content-Type': 'application/json'
    }
  });
  if (response.ok) {
    const data = await response.json();
    if (data.errors) {
      return null;
    }

    dispatch(setUser(data));
    return data;
  }
  return null;
}

export const login = (email, password) => async (dispatch) => {
  const response = await csrfFetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email,
      password
    })
  });


  if (response.ok) {
    const data = await response.json();
    dispatch(setUser(data))
    return null;
  } else if (response.status < 500) {
    const data = await response.json();
    if (data.errors) {
      return data.errors;
    }
  } else {
    return ['An error occurred. Please try again.']
  }

}

export const logout = () => async (dispatch) => {
  const response = await csrfFetch('/api/auth/logout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    }
  });

  if (response.ok) {
    dispatch(removeUser());
  }
};


export const signUp = (username, email, password, url, firstName, lastName) => async (dispatch) => {
  const response = await csrfFetch('/api/auth/signup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username,
      email,
      password,
      profile_picture: url,
      first_name: firstName,
      last_name: lastName
    }),
  });

  if (response.ok) {
    const data = await response.json();
    dispatch(setUser(data))
    return null;
  } else if (response.status < 500) {
    const data = await response.json();
    if (data.errors) {
      return data.errors;
    }
  } else {
    return ['An error occurred. Please try again.']
  }
}

// --- Settings page ----------------------------------------------------------
// Each returns null on success or a list of error messages.

// "first_name : This field is required." -> "First name: This field is required."
const FIELD_NAMES = {
  first_name: 'First name', last_name: 'Last name', username: 'Username',
  email: 'Email', current_password: 'Current password', new_password: 'New password',
  password: 'Password',
};
const friendlyErrors = (errors) => errors.map((error) => {
  const [field, ...rest] = error.split(' : ');
  return rest.length && FIELD_NAMES[field] ? `${FIELD_NAMES[field]}: ${rest.join(' : ')}` : error;
});

const sendJson = async (url, method, body) => {
  let response;
  try {
    response = await csrfFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return { errors: ['Could not reach the server. Check your connection and try again.'] };
  }
  let data = {};
  try {
    data = await response.json();
  } catch {
    // non-JSON error page
  }
  if (response.ok) return { data };
  if (response.status < 500 && Array.isArray(data.errors)) return { errors: friendlyErrors(data.errors) };
  return { errors: ['An error occurred. Please try again.'] };
};

export const updateProfile = ({ username, email, firstName, lastName }) => async (dispatch) => {
  const { data, errors } = await sendJson('/api/auth/profile', 'PUT', {
    username, email, first_name: firstName, last_name: lastName,
  });
  if (errors) return errors;
  dispatch(setUser(data));
  return null;
};

export const changePassword = async (currentPassword, newPassword) => {
  const { errors } = await sendJson('/api/auth/password', 'PUT', {
    current_password: currentPassword, new_password: newPassword,
  });
  return errors || null;
};

export const deleteAccount = (password) => async (dispatch) => {
  const { errors } = await sendJson('/api/auth/account', 'DELETE', { password });
  if (errors) return errors;
  dispatch(removeUser());
  return null;
};

export default sessionSlice.reducer;
