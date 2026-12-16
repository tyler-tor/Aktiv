import React from 'react'
import { FiGithub, FiLinkedin, FiMonitor, FiMoon, FiSun } from 'react-icons/fi'
import Logo from './ui/Logo'
import { useTheme } from '../context/Theme'
import './Footer.css'

const THEME_OPTIONS = [
  { value: 'system', label: 'System', Icon: FiMonitor },
  { value: 'light', label: 'Light', Icon: FiSun },
  { value: 'dark', label: 'Dark', Icon: FiMoon },
]

function Footer() {
  const { theme, setTheme } = useTheme()
  return (
    <footer className='footer'>
      <div className='footer__inner'>
        <Logo />
        <p className='footer__text'>Plan routes, log workouts, cheer on your friends.</p>
        <div className='segmented footer__theme' role='group' aria-label='Colour theme'>
          {THEME_OPTIONS.map(({ value, label, Icon }) => (
            <button key={value} type='button' aria-pressed={theme === value} onClick={() => setTheme(value)}
              title={value === 'system' ? 'Follow your device setting' : `${label} theme`}>
              <Icon aria-hidden='true' /><span>{label}</span>
            </button>
          ))}
        </div>
        <div className='footer__links'>
          <a href='https://www.linkedin.com/in/derek-torrero-02823018a/' target='_blank' rel='noreferrer'
            className='icon-btn' aria-label='LinkedIn (opens in a new tab)'>
            <FiLinkedin aria-hidden='true' />
          </a>
          <a href='https://github.com/tyler-tor' target='_blank' rel='noreferrer'
            className='icon-btn' aria-label='GitHub (opens in a new tab)'>
            <FiGithub aria-hidden='true' />
          </a>
        </div>
      </div>
    </footer>
  )
}

export default Footer
