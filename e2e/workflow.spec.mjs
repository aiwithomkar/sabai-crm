import { expect, test } from '@playwright/test';

test('opening an unread lead preserves the chatbot and produces a reviewable FAQ draft', async ({ page }) => {
  await page.goto('/inbox');
  await page.getByRole('button', { name: 'Suggest a reply' }).click();
  await expect(page.getByText('FAQ source · booking')).toBeVisible();
  const composer = page.getByPlaceholder('Type a freeform WhatsApp reply');
  await expect(composer).toBeEmpty();
  await page.getByRole('button', { name: 'Use in reply' }).click();
  await expect(composer).toHaveValue(/discovery call/);
});
