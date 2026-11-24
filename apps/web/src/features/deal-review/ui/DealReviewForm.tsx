import type { DealReviewCounterparty } from '@skladburg/contracts/reputation/v1/reputation';
import type {
  KeyboardEvent,
  ReactElement,
  SyntheticEvent,
} from 'react';

import {
  useEffect,
  useId,
  useRef,
} from 'react';

import type { CommandAccessValue } from '@/shared/api';

import { getFieldViolations } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import { useNavigationGuard } from '@/shared/routing';
import {
  ActionButton,
  Button,
  CommandErrorNotice,
  LeaveConfirm,
  SelectField,
} from '@/shared/ui';

import type { ReviewTranslate } from '../i18n/reviewSection';
import type { ReviewRatingKindValue } from '../model/reviewFields';

import { usePublishDealReview } from '../api/form/usePublishDealReview';
import { REVIEW_FIELDS } from '../model/reviewFields';

interface DealReviewFormProps {
  access: CommandAccessValue;
  dealId: string;
  kind: ReviewRatingKindValue;
  onClose: () => void;
  onPublished: (counterparty: DealReviewCounterparty, shouldFocus: boolean) => void;
  onRefresh: () => void;
  organizationId: string;
  organizationName: string;
  t: ReviewTranslate;
}

const RATING_OPTIONS = [1, 2, 3, 4, 5] as const;

export const DealReviewForm = ({
  access, dealId, kind, onClose, onPublished, onRefresh, organizationId, organizationName, t,
}: DealReviewFormProps): ReactElement => {
  const { formatNumber } = useI18n();
  const titleId = useId();
  const hintId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const handlePublished = (counterparty: DealReviewCounterparty): void => {
    console.log('> DealReviewForm -> handlePublished:', {});
    const active = document.activeElement;
    onPublished(counterparty, active === document.body || formRef.current?.contains(active) === true);
  };

  const form = usePublishDealReview({ dealId, kind, onPublished: handlePublished, organizationId });
  const { command } = form;
  const { cancelLeave, confirmLeave, isLeavePending, requestLeave } = useNavigationGuard(form.isDirty || command.isPending);
  const violations = command.apiError === undefined ? [] : getFieldViolations(command.apiError);
  const hasExistingReview = violations.some(violation => violation.ruleId === 'review.already_exists');
  const hasChangedCriteria = violations.some(violation => violation.ruleId === 'review.ratings_role');
  const isBlocked = isLeavePending || command.isPending || hasExistingReview || hasChangedCriteria;
  const isEditingDisabled = access.status !== 'allowed' || isBlocked;
  const recoveryMessage = hasExistingReview ? t('review.alreadyPublished') : (hasChangedCriteria ? t('review.roleChanged') : undefined);

  const handleCancel = (): void => {
    console.log('> DealReviewForm -> handleCancel:', {});
    requestLeave(onClose);
  };

  const handleStay = (): void => {
    console.log('> DealReviewForm -> handleStay:', {});
    cancelLeave();
    cancelRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || command.isPending) {
      return;
    }
    event.preventDefault();
    if (isLeavePending) {
      handleStay();
    }
    else {
      handleCancel();
    }
  };

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>): void => {
    console.log('> DealReviewForm -> handleSubmit:', { isEditingDisabled });
    if (isEditingDisabled) {
      event.preventDefault();
      return;
    }
    form.handleSubmit(event);
  };

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  useEffect(() => {
    if (hasExistingReview) {
      onRefresh();
    }
  }, [hasExistingReview, onRefresh]);

  return (
    <form
      aria-describedby={hintId}
      aria-labelledby={titleId}
      autoComplete="off"
      className="flex min-w-0 flex-col gap-3"
      data-testid="deal-review-form"
      noValidate
      onKeyDown={handleKeyDown}
      onSubmit={handleSubmit}
      ref={formRef}
    >
      <h4 className="font-semibold text-on-panel" id={titleId} ref={titleRef} tabIndex={-1}>
        {t('review.openFor', { name: organizationName })}
      </h4>
      <p className="text-sm text-on-panel-muted" id={hintId}>{t('review.publication')}</p>
      {isLeavePending && (
        <LeaveConfirm
          data-testid="deal-review-leave-confirm"
          leaveLabel={t('review.discard')}
          message={t('review.leaveMessage')}
          onLeave={confirmLeave}
          onStay={handleStay}
          stayLabel={t('review.stay')}
        />
      )}
      <fieldset className="flex min-w-0 flex-col gap-2" disabled={isEditingDisabled}>
        {REVIEW_FIELDS[kind].map(field => (
          <div data-testid={`deal-review-rating-${field}`} key={field}>
            <SelectField {...form.getFieldProps(field)} label={t(`review.${field}`)}>
              <option value="" />
              {RATING_OPTIONS.map(rating => <option key={rating} value={String(rating)}>{formatNumber(rating)}</option>)}
            </SelectField>
          </div>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-start gap-2">
        <ActionButton
          access={access}
          command={command}
          data-testid="deal-review-publish"
          errorPlacement="external"
          isDisabled={isBlocked}
          type="submit"
        >
          {t('review.publish')}
        </ActionButton>
        <Button aria-disabled={command.isPending} onClick={handleCancel} ref={cancelRef} variant="secondary">{t('review.cancel')}</Button>
      </div>
      {recoveryMessage !== undefined
        ? <p className="text-sm text-on-panel-muted" role="alert">{recoveryMessage}</p>
        : <CommandErrorNotice command={command} />}
    </form>
  );
};
