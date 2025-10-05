const express = require("express");
const app = express();

app.get("/", (req, res) => res.send("Bot is running! ✅"));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Web server running on port ${PORT}`));
const { Client, GatewayIntentBits, EmbedBuilder, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const fs = require('fs');
const ms = require('ms');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildInvites,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildModeration,
        GatewayIntentBits.GuildEmojisAndStickers,
        GatewayIntentBits.GuildPresences
    ]
});

const PREFIX = '.';
const DATA_DIR = './data';

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
}

const loadData = (file) => {
    const path = `${DATA_DIR}/${file}`;
    if (!fs.existsSync(path)) {
        fs.writeFileSync(path, '{}');
        return {};
    }
    return JSON.parse(fs.readFileSync(path, 'utf8'));
};

const saveData = (file, data) => {
    fs.writeFileSync(`${DATA_DIR}/${file}`, JSON.stringify(data, null, 2));
};

let economy = loadData('economy.json');
let marriages = loadData('marriages.json');
let warnings = loadData('warnings.json');
let invites = loadData('invites.json');
let guildInvites = new Map();
let config = loadData('config.json');
let afkUsers = loadData('afk.json');
let blacklist = loadData('blacklist.json');
let messageStats = loadData('messages.json');

client.once('ready', async () => {
    console.log(`✅ Bot is online as ${client.user.tag}`);
    client.user.setActivity('Use .help for commands', { type: 'PLAYING' });
    
    client.guilds.cache.forEach(async (guild) => {
        const firstInvites = await guild.invites.fetch();
        guildInvites.set(guild.id, new Map(firstInvites.map((invite) => [invite.code, invite.uses])));
    });
});

client.on('inviteCreate', async (invite) => {
    const inviteCache = guildInvites.get(invite.guild.id);
    if (inviteCache) {
        inviteCache.set(invite.code, invite.uses);
    }
});

client.on('presenceUpdate', async (oldPresence, newPresence) => {
    if (!newPresence || !newPresence.member) return;
    
    const STATUS_ROLE_ID = '1423985770460479490';
    const LOG_CHANNEL_ID = '1423985866778611843';
    const KEYWORD = 'blef';
    
    const member = newPresence.member;
    const guild = newPresence.guild;
    
    const logChannel = guild.channels.cache.get(LOG_CHANNEL_ID);
    if (!logChannel) return;
    
    const role = guild.roles.cache.get(STATUS_ROLE_ID);
    if (!role) return;
    
    const hasRole = member.roles.cache.has(STATUS_ROLE_ID);
    
    let hasKeywordInStatus = false;
    if (newPresence.activities) {
        hasKeywordInStatus = newPresence.activities.some(activity => 
            activity.state?.toLowerCase().includes(KEYWORD) || 
            activity.name?.toLowerCase().includes(KEYWORD)
        );
    }
    
    if (hasKeywordInStatus && !hasRole) {
        try {
            await member.roles.add(STATUS_ROLE_ID);
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setDescription(`🎉 | ${member} got ${role} for including \`${KEYWORD}\` in their status.`);
            
            logChannel.send({ embeds: [embed] });
        } catch (error) {
            console.error('Error adding role:', error);
        }
    } else if (!hasKeywordInStatus && hasRole) {
        try {
            await member.roles.remove(STATUS_ROLE_ID);
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setDescription(`💔 | ${member} lost their role because they didn't include vanity link.`);
            
            logChannel.send({ embeds: [embed] });
        } catch (error) {
            console.error('Error removing role:', error);
        }
    }
});

client.on('guildMemberAdd', async (member) => {
    const guildId = member.guild.id;
    
    const welcomeChannelId = config[guildId]?.welcomeChannel;
    if (welcomeChannelId) {
        const welcomeChannel = member.guild.channels.cache.get(welcomeChannelId);
        if (welcomeChannel) {
            const embed = new EmbedBuilder()
                .setColor('#2b2d31')
                .setTitle(`Dobrodošao/la na BLEF™`)
                .setDescription(
                    `<:blef_citanje:1424007452814344222> • https://discord.com/channels/1421960536228102187/1423985864555368498\n` +
                    `<:blef_uzvicnik:1424007284043808810> • https://discord.com/channels/1421960536228102187/1423985862768594969\n` +
                    `<:blef_upitnik:1424007337957654539> • https://discord.com/channels/1421960536228102187/1423985866778611843\n\n` +
                    `Server sada ima **${member.guild.memberCount}** članova.`
                )
                .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
                .setFooter({ text: `@${member.user.tag}`, iconURL: member.user.displayAvatarURL() });
            
            welcomeChannel.send({ content: `${member}`, embeds: [embed] });
        }
    }
    
    const newInvites = await member.guild.invites.fetch();
    const oldInvites = guildInvites.get(guildId);
    const invite = newInvites.find(i => i.uses > (oldInvites.get(i.code) || 0));
    
    guildInvites.set(guildId, new Map(newInvites.map((inv) => [inv.code, inv.uses])));
    
    if (invite) {
        const inviterId = invite.inviter.id;
        const userId = member.user.id;
        
        if (!invites[guildId]) invites[guildId] = {};
        if (!invites[guildId][inviterId]) {
            invites[guildId][inviterId] = { total: 0, joins: 0, leaves: 0, fake: 0, rejoins: 0 };
        }
        
        invites[guildId][inviterId].total++;
        invites[guildId][inviterId].joins++;
        
        if (!invites[guildId][inviterId].invited) invites[guildId][inviterId].invited = [];
        
        const accountAge = Date.now() - member.user.createdTimestamp;
        if (accountAge < 7 * 24 * 60 * 60 * 1000) {
            invites[guildId][inviterId].fake++;
        }
        
        const previousJoin = invites[guildId][inviterId].invited.find(u => u === userId);
        if (previousJoin) {
            invites[guildId][inviterId].rejoins++;
        } else {
            invites[guildId][inviterId].invited.push(userId);
        }
        
        saveData('invites.json', invites);
    }
});

client.on('guildMemberRemove', async (member) => {
    const guildId = member.guild.id;
    
    if (invites[guildId]) {
        for (const inviterId in invites[guildId]) {
            if (invites[guildId][inviterId].invited?.includes(member.user.id)) {
                invites[guildId][inviterId].leaves++;
                saveData('invites.json', invites);
                break;
            }
        }
    }
});

client.on('messageCreate', async (message) => {
    if (!message.guild || message.author.bot) return;
    
    const userId = message.author.id;
    const guildId = message.guild.id;
    
    if (!messageStats[guildId]) messageStats[guildId] = {};
    if (!messageStats[guildId][userId]) messageStats[guildId][userId] = 0;
    messageStats[guildId][userId]++;
    saveData('messages.json', messageStats);
    
    if (afkUsers[userId]) {
        delete afkUsers[userId];
        saveData('afk.json', afkUsers);
        message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription('✅ Your AFK status has been removed.')] }).then(m => setTimeout(() => m.delete(), 5000));
    }
    
    message.mentions.users.forEach(user => {
        if (afkUsers[user.id]) {
            message.reply({ embeds: [new EmbedBuilder().setColor('#FFA500').setDescription(`💤 ${user.tag} is AFK: ${afkUsers[user.id]}`)] });
        }
    });
    
    if (!message.content.startsWith(PREFIX)) return;
    
    const args = message.content.slice(PREFIX.length).trim().split(/ +/);
    const command = args.shift().toLowerCase();
    
    if (blacklist[userId]) {
        return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You are blacklisted from using bot commands.')] });
    }
    
    try {
        if (command === 'help') {
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('📚 Bot Commands')
                .addFields(
                    { name: '💰 Economy', value: '`addmoney`, `bal`, `baltop`, `daily`, `deposit`, `withdraw`, `pay`, `work`, `crime`, `slut`, `sex`, `coinflip`, `blackjack`, `baccarat`, `roulette`, `slots`, `rob`, `plinko`, `mines`', inline: false },
                    { name: '🎮 Fun', value: '`dicksize`, `kiss`, `ship`, `yesno`', inline: false },
                    { name: '💑 Marriage', value: '`marry`, `divorce`', inline: false },
                    { name: '🛡️ Moderation', value: '`ban`, `unban`, `softban`, `kick`, `mute`, `unmute`, `warn`, `clearwarnings`, `purge`, `addemoji`, `removeemoji`, `setmuterole`, `setwelcomechannel`, `permission`, `blacklist`, `unblacklist`, `punishments`, `status`', inline: false },
                    { name: '🎉 Giveaways', value: '`giveaway`, `timediff`', inline: false },
                    { name: '🔧 Utility', value: '`afk`, `avatar`, `banner`, `invites`, `invtop`, `leaderboard`, `messages`, `ping`, `profile`, `rank`, `serverinfo`, `voice`, `whois`, `test`', inline: false }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
                .setTimestamp();
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'bal' || command === 'balance') {
            const target = message.mentions.users.first() || message.author;
            if (!economy[target.id]) economy[target.id] = { wallet: 0, bank: 0 };
            
            const embed = new EmbedBuilder()
                .setColor('#FFD700')
                .setTitle(`💰 ${target.username}'s Balance`)
                .setThumbnail(target.displayAvatarURL())
                .addFields(
                    { name: '💵 Wallet', value: `$${economy[target.id].wallet.toLocaleString()}`, inline: true },
                    { name: '🏦 Bank', value: `$${economy[target.id].bank.toLocaleString()}`, inline: true },
                    { name: '💎 Total', value: `$${(economy[target.id].wallet + economy[target.id].bank).toLocaleString()}`, inline: true }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
                .setTimestamp();
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'baltop' || command === 'leaderboard') {
            const sorted = Object.entries(economy)
                .map(([id, data]) => ({ id, total: data.wallet + data.bank }))
                .sort((a, b) => b.total - a.total)
                .slice(0, 10);
            
            const embed = new EmbedBuilder()
                .setColor('#FFD700')
                .setTitle('🏆 Top 10 Richest Users')
                .setDescription(sorted.map((user, i) => {
                    const member = message.guild.members.cache.get(user.id);
                    return `**${i + 1}.** ${member ? member.user.tag : 'Unknown User'} - $${user.total.toLocaleString()}`;
                }).join('\n') || 'No data yet')
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
                .setTimestamp();
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'daily') {
            const userId = message.author.id;
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            
            const lastDaily = economy[userId].lastDaily || 0;
            const cooldown = 24 * 60 * 60 * 1000;
            
            if (Date.now() - lastDaily < cooldown) {
                const timeLeft = ms(cooldown - (Date.now() - lastDaily), { long: true });
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`⏰ You already claimed your daily reward! Come back in **${timeLeft}**.`)] });
            }
            
            const amount = 1000;
            economy[userId].wallet += amount;
            economy[userId].lastDaily = Date.now();
            saveData('economy.json', economy);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ You claimed your daily reward of **$${amount.toLocaleString()}**!`)] });
        }
        
        else if (command === 'deposit' || command === 'dep') {
            const userId = message.author.id;
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            
            let amount = args[0];
            if (amount === 'all') amount = economy[userId].wallet;
            else amount = parseInt(amount);
            
            if (!amount || amount <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Please specify a valid amount!')] });
            if (amount > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money in your wallet!')] });
            
            economy[userId].wallet -= amount;
            economy[userId].bank += amount;
            saveData('economy.json', economy);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🏦 You deposited **$${amount.toLocaleString()}** into your bank.`)] });
        }
        
        else if (command === 'withdraw' || command === 'with') {
            const userId = message.author.id;
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            
            let amount = args[0];
            if (amount === 'all') amount = economy[userId].bank;
            else amount = parseInt(amount);
            
            if (!amount || amount <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Please specify a valid amount!')] });
            if (amount > economy[userId].bank) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money in your bank!')] });
            
            economy[userId].bank -= amount;
            economy[userId].wallet += amount;
            saveData('economy.json', economy);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`💵 You withdrew **$${amount.toLocaleString()}** from your bank.`)] });
        }
        
        else if (command === 'pay') {
            const userId = message.author.id;
            const target = message.mentions.users.first();
            const amount = parseInt(args[1]);
            
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Please mention a user!')] });
            if (!amount || amount <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Please specify a valid amount!')] });
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (amount > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money!')] });
            if (target.id === userId) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You can\'t pay yourself!')] });
            
            if (!economy[target.id]) economy[target.id] = { wallet: 0, bank: 0 };
            
            economy[userId].wallet -= amount;
            economy[target.id].wallet += amount;
            saveData('economy.json', economy);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`💸 You paid **$${amount.toLocaleString()}** to ${target}.`)] });
        }
        
        else if (command === 'work') {
            const userId = message.author.id;
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            
            const lastWork = economy[userId].lastWork || 0;
            const cooldown = 60 * 60 * 1000;
            
            if (Date.now() - lastWork < cooldown) {
                const timeLeft = ms(cooldown - (Date.now() - lastWork), { long: true });
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`⏰ You're tired! Rest for **${timeLeft}**.`)] });
            }
            
            const jobs = ['programmer', 'doctor', 'teacher', 'chef', 'mechanic', 'artist'];
            const job = jobs[Math.floor(Math.random() * jobs.length)];
            const amount = Math.floor(Math.random() * 500) + 200;
            
            economy[userId].wallet += amount;
            economy[userId].lastWork = Date.now();
            saveData('economy.json', economy);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`💼 You worked as a **${job}** and earned **$${amount.toLocaleString()}**!`)] });
        }
        
        else if (command === 'crime') {
            const userId = message.author.id;
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            
            const lastCrime = economy[userId].lastCrime || 0;
            const cooldown = 2 * 60 * 60 * 1000;
            
            if (Date.now() - lastCrime < cooldown) {
                const timeLeft = ms(cooldown - (Date.now() - lastCrime), { long: true });
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`⏰ You're in hiding! Wait **${timeLeft}**.`)] });
            }
            
            const success = Math.random() > 0.5;
            const amount = Math.floor(Math.random() * 1000) + 500;
            
            economy[userId].lastCrime = Date.now();
            
            if (success) {
                economy[userId].wallet += amount;
                saveData('economy.json', economy);
                message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🦹 You successfully committed a crime and earned **$${amount.toLocaleString()}**!`)] });
            } else {
                economy[userId].wallet = Math.max(0, economy[userId].wallet - amount);
                saveData('economy.json', economy);
                message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`🚔 You got caught and fined **$${amount.toLocaleString()}**!`)] });
            }
        }
        
        else if (command === 'slut' || command === 'sex') {
            const userId = message.author.id;
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            
            const amount = Math.floor(Math.random() * 300) + 100;
            economy[userId].wallet += amount;
            saveData('economy.json', economy);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#FF1493').setDescription(`💋 You earned **$${amount.toLocaleString()}** from your... activities.`)] });
        }
        
        else if (command === 'coinflip' || command === 'cf') {
            const userId = message.author.id;
            const bet = parseInt(args[0]);
            const choice = args[1]?.toLowerCase();
            
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (!bet || bet <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify a bet amount!')] });
            if (bet > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money!')] });
            if (!choice || !['heads', 'tails'].includes(choice)) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Choose heads or tails!')] });
            
            const result = Math.random() > 0.5 ? 'heads' : 'tails';
            
            if (result === choice) {
                economy[userId].wallet += bet;
                saveData('economy.json', economy);
                message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🪙 It's **${result}**! You won **$${bet.toLocaleString()}**!`)] });
            } else {
                economy[userId].wallet -= bet;
                saveData('economy.json', economy);
                message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`🪙 It's **${result}**! You lost **$${bet.toLocaleString()}**.`)] });
            }
        }
        
        else if (command === 'slots') {
            const userId = message.author.id;
            const bet = parseInt(args[0]);
            
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (!bet || bet <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify a bet amount!')] });
            if (bet > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money!')] });
            
            const symbols = ['🍒', '🍋', '🍊', '🍇', '💎', '7️⃣'];
            const result = [
                symbols[Math.floor(Math.random() * symbols.length)],
                symbols[Math.floor(Math.random() * symbols.length)],
                symbols[Math.floor(Math.random() * symbols.length)]
            ];
            
            let winnings = 0;
            if (result[0] === result[1] && result[1] === result[2]) {
                if (result[0] === '💎') winnings = bet * 10;
                else if (result[0] === '7️⃣') winnings = bet * 7;
                else winnings = bet * 3;
            } else if (result[0] === result[1] || result[1] === result[2]) {
                winnings = bet * 1.5;
            }
            
            const resultText = result.join(' | ');
            
            if (winnings > 0) {
                economy[userId].wallet += winnings - bet;
                saveData('economy.json', economy);
                message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🎰 ${resultText}\n\n✅ You won **$${winnings.toLocaleString()}**!`)] });
            } else {
                economy[userId].wallet -= bet;
                saveData('economy.json', economy);
                message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`🎰 ${resultText}\n\n❌ You lost **$${bet.toLocaleString()}**.`)] });
            }
        }
        
        else if (command === 'rob') {
            const userId = message.author.id;
            const target = message.mentions.users.first();
            
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention someone to rob!')] });
            if (target.id === userId) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You can\'t rob yourself!')] });
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (!economy[target.id]) economy[target.id] = { wallet: 0, bank: 0 };
            if (economy[target.id].wallet < 100) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ They don\'t have enough money to rob!')] });
            
            const success = Math.random() > 0.6;
            const amount = Math.floor(economy[target.id].wallet * 0.3);
            
            if (success) {
                economy[userId].wallet += amount;
                economy[target.id].wallet -= amount;
                saveData('economy.json', economy);
                message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🦹 You successfully robbed **$${amount.toLocaleString()}** from ${target}!`)] });
            } else {
                const fine = Math.floor(economy[userId].wallet * 0.2);
                economy[userId].wallet = Math.max(0, economy[userId].wallet - fine);
                saveData('economy.json', economy);
                message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`🚔 You got caught and fined **$${fine.toLocaleString()}**!`)] });
            }
        }
        
        else if (command === 'addmoney') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can use this command!')] });
            }
            
            const target = message.mentions.users.first();
            const amount = parseInt(args[1]);
            
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user!')] });
            if (!amount) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify an amount!')] });
            
            if (!economy[target.id]) economy[target.id] = { wallet: 0, bank: 0 };
            economy[target.id].wallet += amount;
            saveData('economy.json', economy);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ Added **$${amount.toLocaleString()}** to ${target}'s wallet.`)] });
        }
        
        else if (command === 'blackjack' || command === 'bj') {
            const userId = message.author.id;
            const bet = parseInt(args[0]);
            
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (!bet || bet <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify a bet amount!')] });
            if (bet > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money!')] });
            
            const cards = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
            const getCard = () => cards[Math.floor(Math.random() * cards.length)];
            const getValue = (hand) => {
                let value = 0;
                let aces = 0;
                hand.forEach(card => {
                    if (card === 'A') { value += 11; aces++; }
                    else if (['J', 'Q', 'K'].includes(card)) value += 10;
                    else value += parseInt(card);
                });
                while (value > 21 && aces > 0) { value -= 10; aces--; }
                return value;
            };
            
            const playerHand = [getCard(), getCard()];
            const dealerHand = [getCard(), getCard()];
            const playerValue = getValue(playerHand);
            const dealerValue = getValue(dealerHand);
            
            let result, winnings = 0;
            const playerBlackjack = playerValue === 21 && playerHand.length === 2;
            const dealerBlackjack = dealerValue === 21 && dealerHand.length === 2;
            
            if (playerValue > 21) {
                result = '💥 **BUST!** You lose.';
                winnings = -bet;
            } else if (dealerValue > 21) {
                result = '🎉 Dealer busts! You win!';
                winnings = bet;
            } else if (playerBlackjack && dealerBlackjack) {
                result = '🤝 Both have BLACKJACK! Push.';
                winnings = 0;
            } else if (playerBlackjack) {
                result = '🎉 **BLACKJACK!** You win!';
                winnings = bet * 1.5;
            } else if (dealerBlackjack) {
                result = '😢 Dealer has BLACKJACK! You lose.';
                winnings = -bet;
            } else if (playerValue > dealerValue) {
                result = '✅ You win!';
                winnings = bet;
            } else if (playerValue < dealerValue) {
                result = '❌ Dealer wins!';
                winnings = -bet;
            } else {
                result = '🤝 Push! Tie game.';
                winnings = 0;
            }
            
            economy[userId].wallet += winnings;
            saveData('economy.json', economy);
            
            const embed = new EmbedBuilder()
                .setColor(winnings > 0 ? '#00FF00' : winnings < 0 ? '#FF0000' : '#FFA500')
                .setTitle('🃏 Blackjack')
                .addFields(
                    { name: 'Your Hand', value: `${playerHand.join(', ')} (${playerValue})`, inline: true },
                    { name: 'Dealer Hand', value: `${dealerHand.join(', ')} (${dealerValue})`, inline: true },
                    { name: 'Result', value: `${result}\n${winnings > 0 ? '+' : ''}$${winnings.toLocaleString()}`, inline: false }
                )
                .setFooter({ text: `Balance: $${economy[userId].wallet.toLocaleString()}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'baccarat') {
            const userId = message.author.id;
            const bet = parseInt(args[0]);
            const choice = args[1]?.toLowerCase();
            
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (!bet || bet <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify a bet amount!')] });
            if (bet > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money!')] });
            if (!choice || !['player', 'banker', 'tie'].includes(choice)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Choose `player`, `banker`, or `tie`!\nExample: `.baccarat 100 player`')] });
            }
            
            const getCardValue = () => {
                const card = Math.floor(Math.random() * 13) + 1;
                return card > 10 ? 0 : card === 1 ? 1 : card;
            };
            
            const playerTotal = (getCardValue() + getCardValue()) % 10;
            const bankerTotal = (getCardValue() + getCardValue()) % 10;
            
            let winner = playerTotal > bankerTotal ? 'player' : bankerTotal > playerTotal ? 'banker' : 'tie';
            let winnings = 0;
            
            if (choice === winner) {
                if (choice === 'tie') winnings = bet * 8;
                else if (choice === 'banker') winnings = bet * 0.95;
                else winnings = bet;
            } else {
                winnings = -bet;
            }
            
            economy[userId].wallet += winnings;
            saveData('economy.json', economy);
            
            const embed = new EmbedBuilder()
                .setColor(winnings > 0 ? '#00FF00' : winnings < 0 ? '#FF0000' : '#FFA500')
                .setTitle('🎴 Baccarat')
                .addFields(
                    { name: 'Player Score', value: playerTotal.toString(), inline: true },
                    { name: 'Banker Score', value: bankerTotal.toString(), inline: true },
                    { name: 'Winner', value: winner.charAt(0).toUpperCase() + winner.slice(1), inline: true },
                    { name: 'Your Bet', value: `${choice.charAt(0).toUpperCase() + choice.slice(1)}`, inline: true },
                    { name: 'Result', value: `${winnings > 0 ? '✅ You won' : winnings < 0 ? '❌ You lost' : '🤝 Push'} ${winnings > 0 ? '+' : ''}$${Math.abs(winnings).toLocaleString()}!`, inline: true }
                )
                .setFooter({ text: `Balance: $${economy[userId].wallet.toLocaleString()}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'roulette') {
            const userId = message.author.id;
            const bet = parseInt(args[0]);
            const choice = args[1]?.toLowerCase();
            
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (!bet || bet <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify a bet amount!')] });
            if (bet > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money!')] });
            if (!choice) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Choose `red`, `black`, `green`, or a number (0-36)!\nExample: `.roulette 100 red`')] });
            }
            
            const number = Math.floor(Math.random() * 37);
            const redNumbers = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
            const color = number === 0 ? 'green' : redNumbers.includes(number) ? 'red' : 'black';
            
            let winnings = 0;
            
            if (choice === color) {
                winnings = color === 'green' ? bet * 14 : bet;
            } else if (!isNaN(choice) && parseInt(choice) === number) {
                winnings = bet * 35;
            } else {
                winnings = -bet;
            }
            
            economy[userId].wallet += winnings;
            saveData('economy.json', economy);
            
            const embed = new EmbedBuilder()
                .setColor(color === 'red' ? '#FF0000' : color === 'black' ? '#000000' : '#00FF00')
                .setTitle('🎡 Roulette')
                .addFields(
                    { name: 'Number', value: number.toString(), inline: true },
                    { name: 'Color', value: color.charAt(0).toUpperCase() + color.slice(1), inline: true },
                    { name: 'Your Bet', value: choice, inline: true },
                    { name: 'Result', value: `${winnings > 0 ? '✅ You won' : '❌ You lost'} ${winnings > 0 ? '+' : ''}$${Math.abs(winnings).toLocaleString()}!`, inline: false }
                )
                .setFooter({ text: `Balance: $${economy[userId].wallet.toLocaleString()}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'plinko') {
            const userId = message.author.id;
            const bet = parseInt(args[0]);
            
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (!bet || bet <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify a bet amount!')] });
            if (bet > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money!')] });
            
            const multipliers = [0.2, 0.5, 1, 1.5, 2, 3, 5, 3, 2, 1.5, 1, 0.5, 0.2];
            const position = Math.floor(Math.random() * multipliers.length);
            const multiplier = multipliers[position];
            const winnings = Math.floor(bet * multiplier) - bet;
            
            economy[userId].wallet += winnings;
            saveData('economy.json', economy);
            
            const visualization = multipliers.map((m, i) => i === position ? `[${m}x]` : `${m}x`).join(' ');
            
            const embed = new EmbedBuilder()
                .setColor(winnings > 0 ? '#00FF00' : winnings < 0 ? '#FF0000' : '#FFA500')
                .setTitle('🎯 Plinko')
                .setDescription(`The ball landed on **${multiplier}x**!\n\n${visualization}`)
                .addFields(
                    { name: 'Bet', value: `$${bet.toLocaleString()}`, inline: true },
                    { name: 'Multiplier', value: `${multiplier}x`, inline: true },
                    { name: 'Result', value: `${winnings > 0 ? '+' : ''}$${winnings.toLocaleString()}`, inline: true }
                )
                .setFooter({ text: `Balance: $${economy[userId].wallet.toLocaleString()}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'mines') {
            const userId = message.author.id;
            const bet = parseInt(args[0]);
            const mineCount = parseInt(args[1]) || 3;
            
            if (!economy[userId]) economy[userId] = { wallet: 0, bank: 0 };
            if (!bet || bet <= 0) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify a bet amount!')] });
            if (bet > economy[userId].wallet) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have enough money!')] });
            if (mineCount < 1 || mineCount > 24) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mine count must be between 1 and 24!')] });
            
            const totalTiles = 25;
            const mines = [];
            while (mines.length < mineCount) {
                const pos = Math.floor(Math.random() * totalTiles);
                if (!mines.includes(pos)) mines.push(pos);
            }
            
            const revealTile = Math.floor(Math.random() * totalTiles);
            const hitMine = mines.includes(revealTile);
            
            if (hitMine) {
                economy[userId].wallet -= bet;
                saveData('economy.json', economy);
                
                const embed = new EmbedBuilder()
                    .setColor('#FF0000')
                    .setTitle('💣 Mines')
                    .setDescription('💥 **BOOM!** You hit a mine!')
                    .addFields(
                        { name: 'Mines', value: mineCount.toString(), inline: true },
                        { name: 'Result', value: `-$${bet.toLocaleString()}`, inline: true }
                    )
                    .setFooter({ text: `Balance: $${economy[userId].wallet.toLocaleString()}`, iconURL: message.author.displayAvatarURL() });
                
                message.reply({ embeds: [embed] });
            } else {
                const multiplier = 1 + (mineCount * 0.3);
                const winnings = Math.floor(bet * multiplier) - bet;
                economy[userId].wallet += winnings;
                saveData('economy.json', economy);
                
                const embed = new EmbedBuilder()
                    .setColor('#00FF00')
                    .setTitle('💣 Mines')
                    .setDescription('💎 **Safe!** You found a gem!')
                    .addFields(
                        { name: 'Mines', value: mineCount.toString(), inline: true },
                        { name: 'Multiplier', value: `${multiplier.toFixed(2)}x`, inline: true },
                        { name: 'Result', value: `+$${winnings.toLocaleString()}`, inline: true }
                    )
                    .setFooter({ text: `Balance: $${economy[userId].wallet.toLocaleString()}`, iconURL: message.author.displayAvatarURL() });
                
                message.reply({ embeds: [embed] });
            }
        }
        
        else if (command === 'dicksize') {
            const target = message.mentions.users.first() || message.author;
            const size = Math.floor(Math.random() * 15) + 1;
            const bar = '='.repeat(size);
            
            const embed = new EmbedBuilder()
                .setColor('#FF69B4')
                .setDescription(`🍆 ${target.username}'s size:\n8${bar}D\n**${size} inches**`)
                .setFooter({ text: 'This is just for fun!', iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'kiss') {
            const target = message.mentions.users.first();
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention someone to kiss!')] });
            
            const embed = new EmbedBuilder()
                .setColor('#FF1493')
                .setDescription(`💋 ${message.author} kissed ${target}!`)
                .setImage('https://media.tenor.com/F-8rVQH1VdcAAAAC/kiss-anime.gif')
                .setFooter({ text: 'How romantic!', iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'ship') {
            const user1 = message.mentions.users.first() || message.author;
            const user2 = message.mentions.users.size > 1 ? message.mentions.users.last() : message.guild.members.cache.random().user;
            
            const percentage = Math.floor(Math.random() * 101);
            const hearts = '❤️'.repeat(Math.floor(percentage / 10));
            
            const embed = new EmbedBuilder()
                .setColor('#FF1493')
                .setTitle('💕 Love Calculator')
                .setDescription(`${user1} 💖 ${user2}\n\n${hearts}\n**${percentage}% compatible!**`)
                .setFooter({ text: 'Love is in the air!', iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'yesno') {
            const responses = ['Yes! ✅', 'No! ❌', 'Maybe 🤔', 'Definitely! 💯', 'Absolutely not! 🚫', 'Ask again later ⏰'];
            const response = responses[Math.floor(Math.random() * responses.length)];
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('🔮 Magic 8 Ball')
                .setDescription(response)
                .setFooter({ text: `Asked by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'marry') {
            const target = message.mentions.users.first();
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention someone to marry!')] });
            if (target.id === message.author.id) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You can\'t marry yourself!')] });
            if (marriages[message.author.id]) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You\'re already married!')] });
            if (marriages[target.id]) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ They\'re already married!')] });
            
            marriages[message.author.id] = { spouse: target.id, date: Date.now() };
            marriages[target.id] = { spouse: message.author.id, date: Date.now() };
            saveData('marriages.json', marriages);
            
            const embed = new EmbedBuilder()
                .setColor('#FF1493')
                .setTitle('💍 Marriage!')
                .setDescription(`${message.author} and ${target} are now married! 🎉\n\nCongratulations!`)
                .setFooter({ text: 'May your love last forever!', iconURL: message.author.displayAvatarURL() })
                .setTimestamp();
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'divorce') {
            if (!marriages[message.author.id]) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You\'re not married!')] });
            
            const spouseId = marriages[message.author.id].spouse;
            delete marriages[message.author.id];
            delete marriages[spouseId];
            saveData('marriages.json', marriages);
            
            const embed = new EmbedBuilder()
                .setColor('#808080')
                .setTitle('💔 Divorce')
                .setDescription(`${message.author} is now divorced.`)
                .setFooter({ text: 'Better luck next time!', iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'ban') {
            if (!message.member.permissions.has(PermissionFlagsBits.BanMembers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to ban members!')] });
            }
            
            const target = message.mentions.members.first();
            const reason = args.slice(1).join(' ') || 'No reason provided';
            
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user to ban!')] });
            if (!target.bannable) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ I can\'t ban this user!')] });
            
            await target.ban({ reason });
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🔨 ${target.user.tag} has been banned!\nReason: ${reason}`)] });
        }
        
        else if (command === 'unban') {
            if (!message.member.permissions.has(PermissionFlagsBits.BanMembers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to unban members!')] });
            }
            
            const userId = args[0];
            if (!userId) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Provide a user ID!')] });
            
            await message.guild.members.unban(userId);
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ User has been unbanned!`)] });
        }
        
        else if (command === 'kick') {
            if (!message.member.permissions.has(PermissionFlagsBits.KickMembers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to kick members!')] });
            }
            
            const target = message.mentions.members.first();
            const reason = args.slice(1).join(' ') || 'No reason provided';
            
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user to kick!')] });
            if (!target.kickable) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ I can\'t kick this user!')] });
            
            await target.kick(reason);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`👢 ${target.user.tag} has been kicked!\nReason: ${reason}`)] });
        }
        
        else if (command === 'softban') {
            if (!message.member.permissions.has(PermissionFlagsBits.BanMembers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to softban members!')] });
            }
            
            const target = message.mentions.members.first();
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user to softban!')] });
            if (!target.bannable) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ I can\'t softban this user!')] });
            
            await target.ban({ deleteMessageSeconds: 604800 });
            await message.guild.members.unban(target.id);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🔨 ${target.user.tag} has been softbanned (messages deleted)!`)] });
        }
        
        else if (command === 'mute') {
            if (!message.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to mute members!')] });
            }
            
            const target = message.mentions.members.first();
            const time = args[1] || '10m';
            const reason = args.slice(2).join(' ') || 'No reason provided';
            
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user to mute!')] });
            
            const duration = ms(time);
            await target.timeout(duration, reason);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🔇 ${target.user.tag} has been muted for ${time}!\nReason: ${reason}`)] });
        }
        
        else if (command === 'unmute') {
            if (!message.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to unmute members!')] });
            }
            
            const target = message.mentions.members.first();
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user to unmute!')] });
            
            await target.timeout(null);
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🔊 ${target.user.tag} has been unmuted!`)] });
        }
        
        else if (command === 'warn') {
            if (!message.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to warn members!')] });
            }
            
            const target = message.mentions.users.first();
            const reason = args.slice(1).join(' ') || 'No reason provided';
            
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user to warn!')] });
            
            if (!warnings[target.id]) warnings[target.id] = [];
            warnings[target.id].push({ reason, moderator: message.author.id, date: Date.now() });
            saveData('warnings.json', warnings);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#FFA500').setDescription(`⚠️ ${target.tag} has been warned!\nReason: ${reason}\nTotal warnings: ${warnings[target.id].length}`)] });
        }
        
        else if (command === 'clearwarnings') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can clear warnings!')] });
            }
            
            const target = message.mentions.users.first();
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user!')] });
            
            delete warnings[target.id];
            saveData('warnings.json', warnings);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ Cleared all warnings for ${target.tag}!`)] });
        }
        
        else if (command === 'purge' || command === 'clear') {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to manage messages!')] });
            }
            
            const amount = parseInt(args[0]);
            if (!amount || amount < 1 || amount > 100) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Specify a number between 1 and 100!')] });
            }
            
            await message.channel.bulkDelete(amount + 1, true);
            
            const msg = await message.channel.send({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🗑️ Deleted ${amount} messages!`)] });
            setTimeout(() => msg.delete(), 3000);
        }
        
        else if (command === 'punishments') {
            const target = message.mentions.users.first() || message.author;
            const userWarnings = warnings[target.id] || [];
            
            const embed = new EmbedBuilder()
                .setColor('#FFA500')
                .setTitle(`⚠️ Punishments for ${target.tag}`)
                .setDescription(userWarnings.length ? userWarnings.map((w, i) => `**${i + 1}.** ${w.reason}\nBy: <@${w.moderator}> on <t:${Math.floor(w.date / 1000)}:F>`).join('\n\n') : 'No warnings')
                .setThumbnail(target.displayAvatarURL())
                .setFooter({ text: `Total: ${userWarnings.length}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'blacklist') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can blacklist users!')] });
            }
            
            const target = message.mentions.users.first();
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user!')] });
            
            blacklist[target.id] = true;
            saveData('blacklist.json', blacklist);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`🚫 ${target.tag} has been blacklisted from using bot commands!`)] });
        }
        
        else if (command === 'unblacklist') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can unblacklist users!')] });
            }
            
            const target = message.mentions.users.first();
            if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user!')] });
            
            delete blacklist[target.id];
            saveData('blacklist.json', blacklist);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ ${target.tag} has been unblacklisted!`)] });
        }
        
        else if (command === 'setwelcomechannel') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can set the welcome channel!')] });
            }
            
            const channel = message.mentions.channels.first() || message.channel;
            if (!config[message.guild.id]) config[message.guild.id] = {};
            config[message.guild.id].welcomeChannel = channel.id;
            saveData('config.json', config);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ Welcome channel set to ${channel}!`)] });
        }
        
        else if (command === 'setmuterole') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can set the mute role!')] });
            }
            
            const role = message.mentions.roles.first();
            if (!role) return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a role!')] });
            
            if (!config[message.guild.id]) config[message.guild.id] = {};
            config[message.guild.id].muteRole = role.id;
            saveData('config.json', config);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ Mute role set to ${role}!`)] });
        }
        
        else if (command === 'afk') {
            const reason = args.join(' ') || 'AFK';
            afkUsers[message.author.id] = reason;
            saveData('afk.json', afkUsers);
            
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`💤 You're now AFK: ${reason}`)] });
        }
        
        else if (command === 'avatar' || command === 'av') {
            const target = message.mentions.users.first() || message.author;
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle(`${target.username}'s Avatar`)
                .setImage(target.displayAvatarURL({ size: 4096, dynamic: true }))
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'banner') {
            const target = message.mentions.users.first() || message.author;
            const user = await client.users.fetch(target.id, { force: true });
            
            if (!user.bannerURL()) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ This user doesn\'t have a banner!')] });
            }
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle(`${target.username}'s Banner`)
                .setImage(user.bannerURL({ size: 4096, dynamic: true }))
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'invites') {
            const target = message.mentions.users.first() || message.author;
            const guildId = message.guild.id;
            const userData = invites[guildId]?.[target.id] || { total: 0, joins: 0, leaves: 0, fake: 0, rejoins: 0 };
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('Invite Log')
                .setThumbnail(target.displayAvatarURL({ size: 256 }))
                .setDescription(`**${target.username}** has **${userData.total}** total invite(s)\n\n**Stats**\nJoins : ${userData.joins}\nLeft : ${userData.leaves}\nFake : ${userData.fake}\nRejoins : ${userData.rejoins} (lifetime)`)
                .setFooter({ text: `Requested by ${message.author.tag} • danas u ${new Date().toLocaleTimeString('sr-RS', { hour: '2-digit', minute: '2-digit' })}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'invtop') {
            const guildId = message.guild.id;
            const sorted = Object.entries(invites[guildId] || {})
                .map(([id, data]) => ({ id, total: data.total }))
                .sort((a, b) => b.total - a.total)
                .slice(0, 10);
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('🏆 Top Inviters')
                .setDescription(sorted.map((user, i) => {
                    const member = message.guild.members.cache.get(user.id);
                    return `**${i + 1}.** ${member ? member.user.tag : 'Unknown User'} - ${user.total} invites`;
                }).join('\n') || 'No invite data yet')
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'messages') {
            const target = message.mentions.users.first() || message.author;
            const guildId = message.guild.id;
            const count = messageStats[guildId]?.[target.id] || 0;
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('📊 Message Stats')
                .setDescription(`${target} has sent **${count.toLocaleString()}** messages in this server!`)
                .setThumbnail(target.displayAvatarURL())
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'ping') {
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('🏓 Pong!')
                .addFields(
                    { name: 'Bot Latency', value: `${Date.now() - message.createdTimestamp}ms`, inline: true },
                    { name: 'API Latency', value: `${Math.round(client.ws.ping)}ms`, inline: true }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'serverinfo') {
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle(message.guild.name)
                .setThumbnail(message.guild.iconURL({ size: 256 }))
                .addFields(
                    { name: '👑 Owner', value: `<@${message.guild.ownerId}>`, inline: true },
                    { name: '📅 Created', value: `<t:${Math.floor(message.guild.createdTimestamp / 1000)}:F>`, inline: true },
                    { name: '👥 Members', value: message.guild.memberCount.toString(), inline: true },
                    { name: '💬 Channels', value: message.guild.channels.cache.size.toString(), inline: true },
                    { name: '🎭 Roles', value: message.guild.roles.cache.size.toString(), inline: true },
                    { name: '😀 Emojis', value: message.guild.emojis.cache.size.toString(), inline: true }
                )
                .setFooter({ text: `Server ID: ${message.guild.id}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'whois') {
            const target = message.mentions.members.first() || message.member;
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle(`User Information: ${target.user.tag}`)
                .setThumbnail(target.user.displayAvatarURL({ size: 256 }))
                .addFields(
                    { name: '🆔 ID', value: target.user.id, inline: true },
                    { name: '📅 Account Created', value: `<t:${Math.floor(target.user.createdTimestamp / 1000)}:F>`, inline: false },
                    { name: '📥 Joined Server', value: `<t:${Math.floor(target.joinedTimestamp / 1000)}:F>`, inline: false },
                    { name: '🎭 Roles', value: target.roles.cache.map(r => r.toString()).join(', ') || 'None', inline: false }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'profile') {
            const target = message.mentions.users.first() || message.author;
            const guildId = message.guild.id;
            const userId = target.id;
            
            const economyData = economy[userId] || { wallet: 0, bank: 0 };
            const inviteData = invites[guildId]?.[userId] || { total: 0 };
            const messageCount = messageStats[guildId]?.[userId] || 0;
            const spouse = marriages[userId] ? `<@${marriages[userId].spouse}>` : 'Single';
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle(`${target.username}'s Profile`)
                .setThumbnail(target.displayAvatarURL({ size: 256 }))
                .addFields(
                    { name: '💰 Balance', value: `$${(economyData.wallet + economyData.bank).toLocaleString()}`, inline: true },
                    { name: '📨 Invites', value: inviteData.total.toString(), inline: true },
                    { name: '💬 Messages', value: messageCount.toLocaleString(), inline: true },
                    { name: '💍 Marriage', value: spouse, inline: true }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
                .setTimestamp();
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'rank') {
            const target = message.mentions.users.first() || message.author;
            const guildId = message.guild.id;
            const userId = target.id;
            
            const messageCount = messageStats[guildId]?.[userId] || 0;
            const level = Math.floor(Math.sqrt(messageCount / 10));
            const xpForNextLevel = Math.pow(level + 1, 2) * 10;
            const currentXP = messageCount;
            const xpNeeded = xpForNextLevel - currentXP;
            
            const sorted = Object.entries(messageStats[guildId] || {})
                .sort((a, b) => b[1] - a[1]);
            const rank = sorted.findIndex(([id]) => id === userId) + 1;
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle(`📊 ${target.username}'s Rank`)
                .setThumbnail(target.displayAvatarURL({ size: 256 }))
                .addFields(
                    { name: 'Level', value: level.toString(), inline: true },
                    { name: 'Rank', value: `#${rank}`, inline: true },
                    { name: 'Messages', value: messageCount.toLocaleString(), inline: true },
                    { name: 'XP Progress', value: `${currentXP.toLocaleString()} / ${xpForNextLevel.toLocaleString()}\n${xpNeeded.toLocaleString()} XP needed for next level`, inline: false }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'voice') {
            const voiceChannel = message.member.voice.channel;
            if (!voiceChannel) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You\'re not in a voice channel!')] });
            }
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('🔊 Voice Channel Info')
                .addFields(
                    { name: 'Channel', value: voiceChannel.name, inline: true },
                    { name: 'Members', value: voiceChannel.members.size.toString(), inline: true },
                    { name: 'Bitrate', value: `${voiceChannel.bitrate / 1000}kbps`, inline: true }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'giveaway') {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only server managers can create giveaways!')] });
            }
            
            const subcommand = args[0]?.toLowerCase();
            
            if (subcommand === 'start') {
                const duration = args[1];
                const prize = args.slice(2).join(' ');
                
                if (!duration || !prize) {
                    return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Usage: `.giveaway start <duration> <prize>`\nExample: `.giveaway start 1h Free Discord Nitro`')] });
                }
                
                const time = ms(duration);
                if (!time) {
                    return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Invalid duration! Use formats like: 1h, 30m, 1d')] });
                }
                
                const embed = new EmbedBuilder()
                    .setColor('#FF1493')
                    .setTitle('🎉 GIVEAWAY! 🎉')
                    .setDescription(`**Prize:** ${prize}\n**Duration:** ${duration}\n**Ends:** <t:${Math.floor((Date.now() + time) / 1000)}:R>\n\nReact with 🎉 to enter!`)
                    .setFooter({ text: `Hosted by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
                    .setTimestamp(Date.now() + time);
                
                const giveawayMsg = await message.channel.send({ embeds: [embed] });
                await giveawayMsg.react('🎉');
                
                message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription('✅ Giveaway started!')] }).then(m => setTimeout(() => m.delete(), 3000));
            } else if (subcommand === 'end') {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription('🎉 To end a giveaway, delete the giveaway message!')] });
            } else if (subcommand === 'reroll') {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription('🎉 Reply to a giveaway message with `.giveaway reroll` to pick a new winner!')] });
            } else {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Usage: `.giveaway <start|end|reroll>`')] });
            }
        }
        
        else if (command === 'timediff') {
            const time1 = args[0];
            const time2 = args[1];
            
            if (!time1 || !time2) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Usage: `.timediff <time1> <time2>`\nExample: `.timediff 1h 30m`')] });
            }
            
            const ms1 = ms(time1);
            const ms2 = ms(time2);
            
            if (!ms1 || !ms2) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Invalid time format! Use: 1h, 30m, 1d, etc.')] });
            }
            
            const diff = Math.abs(ms1 - ms2);
            const diffStr = ms(diff, { long: true });
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('⏰ Time Difference')
                .addFields(
                    { name: 'Time 1', value: time1, inline: true },
                    { name: 'Time 2', value: time2, inline: true },
                    { name: 'Difference', value: diffStr, inline: false }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'addemoji') {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageEmojisAndStickers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to manage emojis!')] });
            }
            
            const name = args[0];
            const url = args[1] || message.attachments.first()?.url;
            
            if (!name || !url) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Usage: `.addemoji <name> <url or attach image>`')] });
            }
            
            try {
                const emoji = await message.guild.emojis.create({ attachment: url, name: name });
                message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ Emoji ${emoji} added successfully!`)] });
            } catch (error) {
                message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`❌ Failed to add emoji: ${error.message}`)] });
            }
        }
        
        else if (command === 'removeemoji') {
            if (!message.member.permissions.has(PermissionFlagsBits.ManageEmojisAndStickers)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ You don\'t have permission to manage emojis!')] });
            }
            
            const emojiName = args[0];
            if (!emojiName) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Usage: `.removeemoji <emoji name>`')] });
            }
            
            const emoji = message.guild.emojis.cache.find(e => e.name === emojiName);
            if (!emoji) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Emoji not found!')] });
            }
            
            try {
                await emoji.delete();
                message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ Emoji **${emojiName}** removed successfully!`)] });
            } catch (error) {
                message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription(`❌ Failed to remove emoji: ${error.message}`)] });
            }
        }
        
        else if (command === 'permission') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can manage permissions!')] });
            }
            
            const target = message.mentions.members.first() || message.mentions.roles.first();
            if (!target) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user or role to check their permissions!')] });
            }
            
            const permissions = target.permissions || target.members.first()?.permissions;
            if (!permissions) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Could not fetch permissions!')] });
            }
            
            const permList = [
                { name: 'Administrator', value: permissions.has(PermissionFlagsBits.Administrator) },
                { name: 'Manage Server', value: permissions.has(PermissionFlagsBits.ManageGuild) },
                { name: 'Manage Roles', value: permissions.has(PermissionFlagsBits.ManageRoles) },
                { name: 'Manage Channels', value: permissions.has(PermissionFlagsBits.ManageChannels) },
                { name: 'Kick Members', value: permissions.has(PermissionFlagsBits.KickMembers) },
                { name: 'Ban Members', value: permissions.has(PermissionFlagsBits.BanMembers) },
                { name: 'Manage Messages', value: permissions.has(PermissionFlagsBits.ManageMessages) },
                { name: 'Moderate Members', value: permissions.has(PermissionFlagsBits.ModerateMembers) }
            ].map(p => `${p.value ? '✅' : '❌'} ${p.name}`).join('\n');
            
            const embed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('🔒 Permissions')
                .setDescription(`**Target:** ${target}\n\n${permList}`)
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'status') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can change bot status!')] });
            }
            
            const type = args[0]?.toLowerCase();
            const text = args.slice(1).join(' ');
            
            if (!type || !text) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Usage: `.status <playing|watching|listening> <text>`')] });
            }
            
            const activityTypes = {
                'playing': 0,
                'watching': 3,
                'listening': 2
            };
            
            if (!activityTypes[type]) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Invalid type! Use: playing, watching, or listening')] });
            }
            
            client.user.setActivity(text, { type: activityTypes[type] });
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription(`✅ Bot status changed to **${type} ${text}**`)] });
        }
        
        else if (command === 'mare') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can use security commands!')] });
            }
            
            const target = message.mentions.members.first();
            if (!target) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Mention a user to flag for security review!')] });
            }
            
            const embed = new EmbedBuilder()
                .setColor('#FFA500')
                .setTitle('🔒 Security Alert')
                .setDescription(`${target} has been flagged for security review by ${message.author}`)
                .setTimestamp();
            
            message.channel.send({ embeds: [embed] });
        }
        
        else if (command === 'cofke') {
            if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Only administrators can use security commands!')] });
            }
            
            const embed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('🔒 Server Security Check')
                .setDescription('Running security diagnostics...')
                .addFields(
                    { name: 'Members', value: message.guild.memberCount.toString(), inline: true },
                    { name: 'Bots', value: message.guild.members.cache.filter(m => m.user.bot).size.toString(), inline: true },
                    { name: 'Roles', value: message.guild.roles.cache.size.toString(), inline: true },
                    { name: 'Status', value: '✅ All systems operational', inline: false }
                )
                .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
                .setTimestamp();
            
            message.reply({ embeds: [embed] });
        }
        
        else if (command === 'test') {
            const welcomeChannelId = config[message.guild.id]?.welcomeChannel;
            if (!welcomeChannelId) {
                return message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ Welcome channel not set! Use `.setwelcomechannel` first.')] });
            }
            
            const embed = new EmbedBuilder()
                .setColor('#2b2d31')
                .setTitle(`Dobrodošao/la na BLEF™`)
                .setDescription(
                    `<:blef_citanje:1424007452814344222> • https://discord.com/channels/1421960536228102187/1423985864555368498\n` +
                    `<:blef_uzvicnik:1424007284043808810> • https://discord.com/channels/1421960536228102187/1423985862768594969\n` +
                    `<:blef_upitnik:1424007337957654539> • https://discord.com/channels/1421960536228102187/1423985866778611843\n\n` +
                    `Server sada ima **${message.guild.memberCount}** članova.`
                )
                .setThumbnail(message.author.displayAvatarURL({ dynamic: true, size: 256 }))
                .setFooter({ text: `@${message.author.tag}`, iconURL: message.author.displayAvatarURL() });
            
            message.reply({ content: `${message.author}`, embeds: [embed] });
        }
        
        else if (command === 'test2') {
            message.reply({ embeds: [new EmbedBuilder().setColor('#00FF00').setDescription('✅ Bot is working perfectly!')] });
        }
        
    } catch (error) {
        console.error('Command error:', error);
        message.reply({ embeds: [new EmbedBuilder().setColor('#FF0000').setDescription('❌ An error occurred while executing this command!')] });
    }
});

const token = process.env.DISCORD_BOT_TOKEN;
if (!token) {
    console.error('❌ DISCORD_BOT_TOKEN is not set in environment variables!');
    process.exit(1);
}

client.login(token);
