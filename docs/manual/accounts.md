# Accounts for everyone at home

**English** · [Deutsch](accounts.de.md)

"Is it the internet or my phone?" With an account of their own, everyone at home can look for themselves. An ordinary account sees the Status page but not the Workbench, and cannot change anything.

![The dashboard on a phone](images/phone-en.webp)

## Invite somebody

1. Open **Workbench → Users** and press **+ User**.
2. Enter name and e-mail address and press **Create and invite user**.
3. DomusVigil shows a link. Pass it on in person, because DomusVigil does not send e-mails itself yet. It is valid for seven days and works once.
4. The invited person opens the link and chooses a password.

For the link to work on other devices, [`DOMUSVIGIL_PUBLIC_URL`](../deploy.md#steps) has to be right.

If somebody should help to manage, grant that afterwards with the user, under the roles and rights.

## Require a passkey or a second factor

A password alone can be guessed or stolen. Under **Workbench → Settings → Sign-in protection** you ask for more, separately for everyone who administers and for everyone else:

- **Two-factor sign-in:** a code from an authenticator app, or a passkey.
- **Passkeys only:** the authenticator app is not enough then. This needs a fixed address with `https://` ([`DOMUSVIGIL_PUBLIC_URL`](../deploy.md#steps)).

The requirement counts from the next sign-in: whoever does not meet it yet sees only the setup until it is done. Whoever is signed in already goes on and gets a notice.

**So that you do not lock yourself out:** set up a passkey for yourself first, and best a second one on another device. Whoever manages the sign-in protection can also switch the requirement for administrators off after signing in, on the page that asks for the setup.

**Lost a device?** An admin opens **Workbench → Users**, chooses the person and resets the second factor or the passkeys there. When no admin gets in any more, there is the [emergency access](problems.md#no-admin-can-sign-in-any-more).

## Sign in with a provider

Whoever already has an account at Google, Microsoft Entra ID, Keycloak, Authentik or Authelia can sign in with it. Set it up under **Workbench → Settings → Sign-in protection → Sign-in through a provider**. The redirect URI the provider needs is shown there too. What to enter at the provider is explained in the [guide of basis-app](https://github.com/motom001/basis-app/blob/main/docs/manual/oidc.md#at-the-provider).

- DomusVigil knows a person by their confirmed e-mail address. Whoever has no account does not get in, unless you allow creating one.
- What you require holds here too: passkey or second factor.
- The provider sees who signs in and when, but nothing of your home.

## Wrong passwords and blocks

After too many failed tries DomusVigil blocks signing in for a while. Under **Sign-in protection** you set when and for how long, which addresses are never blocked, and lift a block.

## My account

At the top right, beside your name, you open **My account**:

- **Account:** name, picture and language
- **Security:** password, passkeys, second factor and the devices you are signed in on
- **Display:** font size and design

A passkey is the most convenient: you sign in with your fingerprint, face or device PIN. For that, DomusVigil needs a fixed address with `https://`.
