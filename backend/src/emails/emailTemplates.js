export function createWelcomeEmailTemplate(name, clientURL) {
  return `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Welcome to HiiHello</title>
  </head>
  <body style="font-family: 'Arial', sans-serif; line-height: 1.7; color: #2d3748; max-width: 620px; margin: 0 auto; padding: 0; background-color: #edf2f7;">
    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 30px; text-align: center;">
      <div style="width: 70px; height: 70px; background: white; border-radius: 16px; margin: 0 auto 15px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
        <span style="font-size: 32px;">👋</span>
      </div>
      <h1 style="color: white; margin: 0; font-size: 26px; font-weight: 600; letter-spacing: 0.5px;">Welcome to HiiHello!</h1>
      <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">Your new messaging experience starts here</p>
    </div>
    <div style="background-color: #ffffff; padding: 40px 35px; border-radius: 0 0 16px 16px; margin: 0 15px;">
      <p style="font-size: 17px; color: #667eea; margin-bottom: 20px;"><strong>Hey ${name}! 🎉</strong></p>
      <p style="color: #4a5568; margin-bottom: 25px;">Thanks for joining HiiHello! We're thrilled to have you on board. Connect with your friends and family instantly, share moments, and stay in touch no matter where you are.</p>
      
      <div style="background: linear-gradient(135deg, #f6f8ff 0%, #f0e6ff 100%); padding: 25px; border-radius: 12px; margin: 25px 0;">
        <p style="font-size: 15px; margin: 0 0 15px 0; color: #553c9a; font-weight: 600;">🚀 Quick Start Guide:</p>
        <div style="margin-left: 5px;">
          <p style="margin: 8px 0; color: #4a5568;">✨ Complete your profile</p>
          <p style="margin: 8px 0; color: #4a5568;">🔍 Discover and add friends</p>
          <p style="margin: 8px 0; color: #4a5568;">💬 Send your first message</p>
          <p style="margin: 8px 0; color: #4a5568;">📸 Share photos & videos</p>
        </div>
      </div>
      
      <div style="text-align: center; margin: 35px 0;">
        <a href="${clientURL}" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; padding: 14px 40px; border-radius: 8px; font-weight: 600; display: inline-block; box-shadow: 0 4px 15px rgba(102, 126, 234, 0.4);">Get Started →</a>
      </div>
      
      <p style="color: #718096; font-size: 14px; margin-bottom: 5px;">Questions? Just reply to this email - we're always happy to help!</p>
      
      <p style="margin-top: 30px; margin-bottom: 0; color: #4a5568;">Cheers,<br><strong style="color: #667eea;">The HiiHello Team</strong></p>
    </div>
    
    <div style="text-align: center; padding: 25px; color: #a0aec0; font-size: 11px;">
      <p style="margin: 0 0 10px;">© 2026 HiiHello. Made with ❤️</p>
      <p style="margin: 0;">
        <a href="#" style="color: #667eea; text-decoration: none; margin: 0 8px;">Privacy</a> |
        <a href="#" style="color: #667eea; text-decoration: none; margin: 0 8px;">Terms</a> |
        <a href="#" style="color: #667eea; text-decoration: none; margin: 0 8px;">Help</a>
      </p>
    </div>
  </body>
  </html>
  `;
}