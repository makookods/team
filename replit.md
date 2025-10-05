# Overview

This is a Discord bot application that provides server management, economy, and social features. The bot uses Discord.js v14 to interact with Discord's API and includes features like user economy system, marriage system, moderation tools (warnings), invite tracking, and various utility commands. The application also runs an Express web server to maintain bot uptime and provide a health check endpoint.

# Recent Changes

**October 5, 2025 - Render Deployment Fix**
- Fixed duplicate `Client` declaration error that was causing deployment failures on Render
- Moved project files to `src/` folder to match Render's expected directory structure
- Added `start` script to package.json for proper Render deployment (`npm start`)
- Configured environment variable support for Discord bot token (DISCORD_BOT_TOKEN)
- Added .gitignore file to exclude node_modules and data files from version control
- Bot is now fully compatible with Render's free tier deployment

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Bot Architecture

**Problem:** Need a multi-featured Discord bot with persistent data storage  
**Solution:** Command-based bot using Discord.js with file-based JSON storage  
**Rationale:** File-based storage is simple to implement and suitable for small to medium-sized Discord servers without requiring external database setup

### Core Components

1. **Discord Client Configuration**
   - Uses multiple gateway intents (Guilds, GuildMembers, GuildMessages, GuildInvites, MessageContent, GuildModeration, GuildEmojisAndStickers, GuildPresences)
   - Enables comprehensive bot functionality including message reading, member tracking, and moderation capabilities
   - Prefix-based command system using '.' as the command prefix

2. **Data Persistence Layer**
   - File-based JSON storage in `./data` directory
   - Separate JSON files for different features:
     - `economy.json` - User currency/balance tracking
     - `marriages.json` - User relationship tracking
     - `warnings.json` - Moderation warning system
     - `invites.json` - Server invite tracking
     - `config.json` - Bot configuration settings
     - `afk.json` - User AFK status tracking
     - `blacklist.json` - User/server blacklist
     - `messages.json` - Message count tracking
   - Auto-creates data directory and files if they don't exist
   - In-memory caching with `loadData()` and `saveData()` helper functions

3. **Feature Modules**
   - **Economy System:** Virtual currency management for users
   - **Marriage System:** Social relationship features between users
   - **Moderation Tools:** Warning system for server management
   - **Invite Tracking:** Monitor and track server invitations
   - **Message Tracking:** Track user message counts

## Web Server Architecture

**Problem:** Discord bots on free hosting need to stay alive  
**Solution:** Express.js web server with health check endpoint  
**Rationale:** Provides HTTP endpoint for uptime monitoring services to ping, preventing bot from sleeping on free hosting platforms

- Simple Express server on port 3000 (configurable via PORT environment variable)
- Single GET endpoint at "/" returning "Bot is running! ✅"
- Runs alongside Discord bot in same process

## Technology Stack

- **Runtime:** Node.js
- **Discord Library:** Discord.js v14.22.1
- **Web Framework:** Express.js v5.1.0
- **Time Parsing:** ms v2.1.3 (for parsing human-readable time durations)
- **Data Storage:** File system (fs module) with JSON format

## Design Patterns

1. **Singleton Pattern:** Single Discord client instance managing all bot operations
2. **Factory Pattern:** `loadData()` function creates and initializes JSON files as needed
3. **Lazy Loading:** Data files loaded once at startup and kept in memory
4. **Synchronous I/O:** Uses synchronous file operations for simplicity (suitable for small-scale applications)

# External Dependencies

## Discord API
- **Service:** Discord.js library (v14.22.1)
- **Purpose:** Primary interface for Discord bot functionality
- **Features Used:** 
  - Embeds (EmbedBuilder)
  - Buttons and Action Rows
  - Permission management
  - Multiple gateway intents for comprehensive server monitoring

## NPM Packages
- **express** (v5.1.0): Web server for uptime monitoring
- **ms** (v2.1.3): Time duration parsing utility
- **discord.js** (v14.22.1): Discord API wrapper

## File System
- Local JSON file storage for all persistent data
- No external database required
- Data stored in `./data` directory with separate files per feature

## Environment Variables
- **PORT:** Web server port configuration (defaults to 3000)
- **Discord Token:** Required for bot authentication (not visible in code but needed for deployment)