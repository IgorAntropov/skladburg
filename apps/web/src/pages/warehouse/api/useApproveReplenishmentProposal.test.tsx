import type {
  ReactElement,
  ReactNode,
} from 'react';

import { create } from '@bufbuild/protobuf';
import {
  Code,
  ConnectError,
} from '@connectrpc/connect';
import {
  ErrorCode,
  ErrorDetailSchema,
} from '@skladburg/contracts/common/v1/error';
import { MoneySchema } from '@skladburg/contracts/common/v1/money';
import { ReplenishmentProposalService } from '@skladburg/contracts/wms/v1/replenishment_proposal';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  act,
  renderHook,
  waitFor,
} from '@testing-library/react';
import {
  expect,
  it,
  vi,
} from 'vitest';

import { ApiRuntimeProvider } from '@/shared/api';
import { createTestRuntime } from '@/shared/api/index.testing';

import { useApproveReplenishmentProposal } from './useApproveReplenishmentProposal';

const WAREHOUSE_ID = '00000000-0000-4000-8000-000000000001';
const PRODUCT_ID = '00000000-0000-4000-8000-000000000002';
const DEAL_ID = '00000000-0000-4000-8000-000000000003';

it('requests a fresh quote on changed terms and returns a deal only after a fresh explicit approval', async () => {
  const expectedTotal = create(MoneySchema, { amountMinor: 5_796_000n, currencyCode: 'RUB' });
  const staleToken = 'a'.repeat(64);
  const freshToken = 'b'.repeat(64);
  const approve = vi.fn((request: { calculationToken: string }) => {
    if (request.calculationToken === staleToken) {
      throw new ConnectError('failed', Code.InvalidArgument, undefined, [{
        desc: ErrorDetailSchema,
        value: create(ErrorDetailSchema, {
          code: ErrorCode.VALIDATION_FAILED,
          params: {
            case: 'validationFailed',
            value: { violations: [{ fieldPath: 'calculation_token', ruleId: 'replenishment.terms_changed' }] },
          },
        }),
      }]);
    }
    return { dealId: DEAL_ID };
  });
  const onTermsChanged = vi.fn();
  const onApproved = vi.fn();
  const runtime = createTestRuntime({
    routes: router => router.service(ReplenishmentProposalService, { approveReplenishmentProposal: approve }),
  });
  const client = new QueryClient({ defaultOptions: { mutations: { networkMode: 'always' } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <ApiRuntimeProvider runtime={runtime}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ApiRuntimeProvider>
  );
  const { rerender, result } = renderHook((calculationToken: string) => useApproveReplenishmentProposal({
    calculationToken, expectedTotal, productId: PRODUCT_ID, warehouseId: WAREHOUSE_ID,
  }, { onApproved, onTermsChanged }), { initialProps: staleToken, wrapper });

  act(() => {
    result.current.run();
  });
  await waitFor(() => {
    expect(onTermsChanged).toHaveBeenCalledTimes(1);
  });
  expect(onApproved).not.toHaveBeenCalled();

  rerender(freshToken);
  await waitFor(() => {
    expect(result.current.isPending).toBe(false);
  });
  expect(approve).toHaveBeenCalledTimes(1);
  act(() => {
    result.current.run();
  });
  await waitFor(() => {
    expect(onApproved).toHaveBeenCalledWith(DEAL_ID);
  });
  expect(approve).toHaveBeenLastCalledWith(expect.objectContaining({ calculationToken: freshToken, expectedTotal }), expect.anything());
});
