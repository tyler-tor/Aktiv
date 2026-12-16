import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
import { FiLock } from 'react-icons/fi';
import { authenticate, updateProfile, changePassword, deleteAccount } from '../../store/session';
import { setProfilePicture } from '../../store/uploads';
import ImageUploadComponent from '../ImageUploadComponenet';
import Avatar from '../ui/Avatar';
import usePageTitle from '../../hooks/usePageTitle';
import './Settings.css';

// Errors (role=alert) or a success line (role=status) under a form.
function FormMessages({ errors, success }) {
  return (
    <>
      <div className='form-errors' role='alert'>
        {errors.map((error, i) => <p key={i} className='form-error'>{error}</p>)}
      </div>
      <p className='settings__success' role='status'>{success}</p>
    </>
  );
}

function ProfileSection({ user, readOnly }) {
  const dispatch = useDispatch();
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [errors, setErrors] = useState([]);
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    setSuccess('');
    const result = await dispatch(updateProfile({ username, email, firstName, lastName }));
    setBusy(false);
    if (result) setErrors(result);
    else setSuccess('Profile saved.');
  };

  return (
    <section className='card settings__section' aria-labelledby='settings-profile'>
      <h2 id='settings-profile' className='settings__heading'>Profile</h2>
      <form className='form' onSubmit={onSubmit}>
        <fieldset className='fieldset form' disabled={readOnly}>
          <div className='field-row'>
            <div className='field'>
              <label htmlFor='st-first'>First name</label>
              <input id='st-first' className='input' autoComplete='given-name' required maxLength={100}
                value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className='field'>
              <label htmlFor='st-last'>Last name</label>
              <input id='st-last' className='input' autoComplete='family-name' required maxLength={100}
                value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </div>
          <div className='field'>
            <label htmlFor='st-username'>Username</label>
            <input id='st-username' className='input' autoComplete='username' required maxLength={40}
              value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          <div className='field'>
            <label htmlFor='st-email'>Email</label>
            <input id='st-email' type='email' className='input' autoComplete='email' required maxLength={255}
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <FormMessages errors={errors} success={success} />
          <div>
            <button type='submit' className='btn btn--primary' disabled={busy}>
              {busy ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}

function PictureSection({ user, readOnly }) {
  const dispatch = useDispatch();
  const [errors, setErrors] = useState([]);
  const [success, setSuccess] = useState('');

  // Called by the upload component once the image is in the bucket.
  const onUploaded = async (url) => {
    setErrors([]);
    setSuccess('');
    if (await setProfilePicture(url)) {
      await dispatch(authenticate());
      setSuccess('Profile picture updated.');
    } else {
      setErrors(['Could not save the picture. Please try again.']);
    }
  };

  return (
    <section className='card settings__section' aria-labelledby='settings-picture'>
      <h2 id='settings-picture' className='settings__heading'>Profile picture</h2>
      <div className='settings__picture'>
        <Avatar user={user} size='lg' name='Your current profile picture' />
        {readOnly ? (
          <p className='field-hint'>Changing the picture is turned off for the demo account.</p>
        ) : (
          <div>
            <span className='sr-only' id='settings-picture-label'>New profile picture</span>
            <ImageUploadComponent setUrl={onUploaded} labelledBy='settings-picture-label' />
          </div>
        )}
      </div>
      <FormMessages errors={errors} success={success} />
    </section>
  );
}

function PasswordSection({ readOnly }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState([]);
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setErrors([]);
    setSuccess('');
    if (next !== repeat) {
      setErrors(['New passwords do not match.']);
      return;
    }
    setBusy(true);
    const result = await changePassword(current, next);
    setBusy(false);
    if (result) {
      setErrors(result);
    } else {
      setCurrent('');
      setNext('');
      setRepeat('');
      setSuccess('Password changed.');
    }
  };

  return (
    <section className='card settings__section' aria-labelledby='settings-password'>
      <h2 id='settings-password' className='settings__heading'>Password</h2>
      <form className='form' onSubmit={onSubmit}>
        <fieldset className='fieldset form' disabled={readOnly}>
          <div className='field'>
            <label htmlFor='st-current'>Current password</label>
            <input id='st-current' type='password' className='input' autoComplete='current-password' required
              value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className='field-row'>
            <div className='field'>
              <label htmlFor='st-new'>New password</label>
              <input id='st-new' type='password' className='input' autoComplete='new-password' required minLength={8}
                aria-describedby='st-new-hint' value={next} onChange={(e) => setNext(e.target.value)} />
              <span className='field-hint' id='st-new-hint'>At least 8 characters.</span>
            </div>
            <div className='field'>
              <label htmlFor='st-repeat'>Repeat new password</label>
              <input id='st-repeat' type='password' className='input' autoComplete='new-password' required
                value={repeat} onChange={(e) => setRepeat(e.target.value)} />
            </div>
          </div>
          <FormMessages errors={errors} success={success} />
          <div>
            <button type='submit' className='btn btn--primary' disabled={busy}>
              {busy ? 'Changing...' : 'Change password'}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}

function DeleteSection({ readOnly }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef(null);

  // Move focus to the password box when the confirm step opens.
  useEffect(() => { if (confirming) passwordRef.current?.focus(); }, [confirming]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    const result = await dispatch(deleteAccount(password));
    if (result) {
      setErrors(result);
      setBusy(false);
    } else {
      navigate('/', { replace: true });
    }
  };

  return (
    <section className='card settings__section settings__danger' aria-labelledby='settings-delete'>
      <h2 id='settings-delete' className='settings__heading'>Delete account</h2>
      <p className='settings__text'>
        Permanently deletes your account with all of your routes, workouts, comments and friends. This can't be undone.
      </p>
      {!confirming ? (
        <div>
          <button type='button' className='btn btn--danger-outline' disabled={readOnly}
            onClick={() => setConfirming(true)}>
            Delete my account...
          </button>
        </div>
      ) : (
        <form className='form' onSubmit={onSubmit}>
          <div className='field'>
            <label htmlFor='st-delete-password'>Enter your password to confirm</label>
            <input id='st-delete-password' type='password' className='input' autoComplete='current-password'
              required ref={passwordRef} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <FormMessages errors={errors} success='' />
          <div className='btn-row'>
            <button type='button' className='btn btn--secondary' disabled={busy}
              onClick={() => { setConfirming(false); setPassword(''); setErrors([]); }}>
              Cancel
            </button>
            <button type='submit' className='btn btn--danger' disabled={busy}>
              {busy ? 'Deleting...' : 'Permanently delete account'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function Settings() {
  usePageTitle('Settings');
  const user = useSelector((state) => state.session.user);
  const readOnly = Boolean(user.isDemo);

  return (
    <div className='page page--narrow settings'>
      <h1 className='page-title'>Account settings</h1>
      {readOnly && (
        <p className='settings__demo' role='note'>
          <FiLock aria-hidden='true' />
          <span>
            You're using the shared demo account, so these settings are read-only.
            Sign up for your own account to edit your profile, picture and password.
          </span>
        </p>
      )}
      <ProfileSection user={user} readOnly={readOnly} />
      <PictureSection user={user} readOnly={readOnly} />
      <PasswordSection readOnly={readOnly} />
      <DeleteSection readOnly={readOnly} />
    </div>
  );
}
