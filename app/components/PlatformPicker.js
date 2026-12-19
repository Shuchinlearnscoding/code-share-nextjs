'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import './PlatformPicker.css';

const OTHER_VALUE = 'other';

/**
 * Searchable platform selector. Replaces a native <select> holding 61
 * <option>s in byte order, which testers could not search and could not
 * predict the order of. Category is a separate filter so the two choices
 * ("what kind of thing" / "which one") are not collapsed into one long list.
 */
export default function PlatformPicker({
  platforms,
  value,
  onChange,
  t,
  disabled = false,
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);

  const selected = useMemo(
    () => platforms.find((p) => p.id === value) || null,
    [platforms, value],
  );

  const categories = useMemo(() => {
    const seen = new Map();
    for (const p of platforms) {
      if (p.categoryName && !seen.has(p.categoryName)) seen.set(p.categoryName, p.categoryName);
    }
    return [...seen.keys()];
  }, [platforms]);

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    return platforms
      .filter((p) => !category || p.categoryName === category)
      .filter((p) => !term || p.name.toLowerCase().includes(term))
      .slice(0, 50);
  }, [platforms, query, category]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const pick = (platform) => {
    onChange(platform.id);
    setQuery('');
    setIsOpen(false);
  };

  const pickOther = () => {
    onChange(OTHER_VALUE);
    setQuery('');
    setIsOpen(false);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((i) => Math.min(i + 1, matches.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && isOpen) {
      event.preventDefault();
      const platform = matches[activeIndex];
      if (platform) pick(platform);
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const selectedLabel =
    value === OTHER_VALUE ? t('manageCode.modal.other') : selected?.name || '';

  return (
    <div className="platform-picker" ref={containerRef}>
      <div className="platform-picker-row">
        <select
          className="form-select platform-picker-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          disabled={disabled}
          aria-label={t('manageCode.modal.categoryLabel')}
        >
          <option value="">{t('manageCode.modal.allCategories')}</option>
          {categories.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>

        <div className="platform-picker-input-wrap">
          <input
            type="text"
            className="form-input platform-picker-input"
            value={isOpen ? query : selectedLabel}
            placeholder={t('manageCode.modal.platformSearchPlaceholder')}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
              setIsOpen(true);
            }}
            onFocus={() => {
              setQuery('');
              setActiveIndex(0);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            role="combobox"
            aria-expanded={isOpen}
            aria-controls="platform-picker-list"
            autoComplete="off"
          />
          {selectedLabel && !isOpen && (
            <button
              type="button"
              className="platform-picker-clear"
              onClick={() => onChange('')}
              aria-label={t('manageCode.modal.clearPlatform')}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <ul className="platform-picker-list" id="platform-picker-list" role="listbox">
          {matches.length === 0 && (
            <li className="platform-picker-empty">{t('manageCode.modal.noPlatformMatch')}</li>
          )}

          {matches.map((platform, index) => (
            <li key={platform.id}>
              <button
                type="button"
                className={`platform-picker-option ${index === activeIndex ? 'active' : ''}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => pick(platform)}
                role="option"
                aria-selected={platform.id === value}
              >
                <span className="platform-picker-name">{platform.name}</span>
                <span className="platform-picker-meta">
                  {[
                    platform.categoryName,
                    platform.brandName,
                    platform.productType === 'credit_card' ? '信用卡'
                      : platform.productType === 'bank_account' ? '銀行帳戶' : null,
                    platform.brandDisplayName,
                  ].filter(Boolean).join(' · ')}
                  {platform.codeCount > 0
                    ? ` · ${t('manageCode.modal.codeCount', { count: platform.codeCount })}`
                    : ` · ${t('home.platformWanted')}`}
                </span>
              </button>
            </li>
          ))}

          <li>
            <button
              type="button"
              className="platform-picker-option platform-picker-other"
              onClick={pickOther}
            >
              {t('manageCode.modal.other')}
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
