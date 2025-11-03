'use server';
/**
 * @fileOverview Admin actions that require elevated privileges.
 *
 * - resetUserPassword - A flow for securely resetting a user's password.
 * - ResetUserPasswordInput - The input type for the resetUserPassword flow.
 */
import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import * as admin from 'firebase-admin';

const ResetUserPasswordInputSchema = z.object({
  email: z.string().email().describe("The email of the user whose password should be reset."),
  newPassword: z.string().min(6).describe("The user's new password."),
});
export type ResetUserPasswordInput = z.infer<typeof ResetUserPasswordInputSchema>;

// Initialize Firebase Admin SDK if not already initialized
if (!admin.apps.length) {
  // When running in a Google Cloud environment, the SDK automatically detects the service account credentials
  // and project ID without needing explicit configuration.
  admin.initializeApp();
}

const auth = admin.auth();

const resetUserPasswordFlow = ai.defineFlow(
  {
    name: 'resetUserPasswordFlow',
    inputSchema: ResetUserPasswordInputSchema,
    outputSchema: z.object({
      success: z.boolean(),
      message: z.string(),
    }),
  },
  async ({ email, newPassword }) => {
    try {
      const userRecord = await auth.getUserByEmail(email);
      await auth.updateUser(userRecord.uid, {
        password: newPassword,
      });
      return {
        success: true,
        message: `Successfully updated password for ${email}.`,
      };
    } catch (error: any) {
      console.error("Error resetting password:", error);
      const message = error.code === 'auth/user-not-found' 
        ? 'User with this email does not exist.'
        : 'An unexpected error occurred while resetting the password.';
      return { success: false, message };
    }
  }
);


export async function resetUserPassword(input: ResetUserPasswordInput): Promise<{ success: boolean; message: string; }> {
    return await resetUserPasswordFlow(input);
}
